import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Plus,
  RefreshCw,
  Search,
  User as UserIcon,
  X,
} from 'lucide-react';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { DueSoonBadge, OverdueBadge, TaskStatusBadge } from '../components/StatusBadge';
import { TiltStatCard } from '../components/TiltStatCard';
import { useAuth } from '../context/AuthContext';
import { formatReadableError } from '../firebase/config';
import { AppLayout } from '../layouts/AppLayout';
import {
  subscribeAllTasks,
  subscribeMyTasks,
  subscribeVolunteers,
} from '../services/firestoreService';
import type { Task, TaskStatus, VolunteerInvite } from '../types';
import { TASK_STATUS_OPTIONS } from '../types';
import {
  type CalendarTaskDateRole,
  type CalendarViewMode,
  DEFAULT_TIMEZONE,
  doesTaskOverlapDate,
  doesTaskOverlapRange,
  formatShortDayLabel,
  getCalendarTaskStyle,
  getDateRangeForView,
  getMonthGrid,
  getNormalizedTaskDates,
  getPeriodHeading,
  getTaskDateRole,
  getTodayInTimezone,
  getWeekDates,
  getWeekdayLabels,
  isTaskDueSoonOnDate,
  isTaskOverdueOnDate,
  parseIsoParts,
  stepAnchorDate,
} from '../utils/calendar';
import { formatDisplayDate } from '../utils/validation';

type CalendarStatusFilter = 'All' | TaskStatus | 'Overdue';

const STATUS_FILTER_OPTIONS: CalendarStatusFilter[] = [
  'All',
  ...TASK_STATUS_OPTIONS,
  'Overdue',
];

const VIEW_MODES: { value: CalendarViewMode; label: string }[] = [
  { value: 'month', label: 'Month' },
  { value: 'week', label: 'Week' },
  { value: 'day', label: 'Day' },
];

const LEGEND_ITEMS: { label: string; dotClass: string }[] = [
  { label: 'Not Started', dotClass: 'bg-outline' },
  { label: 'In Progress', dotClass: 'bg-brand-blue' },
  { label: 'Pending', dotClass: 'bg-warning' },
  { label: 'Completed', dotClass: 'bg-success' },
  { label: 'On Hold', dotClass: 'bg-[#6e6485]' },
  { label: 'Overdue', dotClass: 'bg-error' },
];

const ROLE_ORDER: Record<CalendarTaskDateRole, number> = {
  single: 0,
  end: 1,
  start: 2,
  middle: 3,
  outside: 4,
};

function getRoleLabel(role: CalendarTaskDateRole): string | null {
  switch (role) {
    case 'start':
      return 'Start';
    case 'end':
      return 'Due';
    case 'middle':
      return 'Ongoing';
    default:
      return null;
  }
}

function getChipShapeClasses(role: CalendarTaskDateRole): string {
  switch (role) {
    case 'start':
      return 'rounded-l-[6px] rounded-r-[2px] border-l-[3px]';
    case 'end':
      return 'rounded-r-[6px] rounded-l-[2px] border-r-[3px]';
    case 'middle':
      return 'rounded-[2px] opacity-90';
    case 'single':
    default:
      return 'rounded-[6px] border-l-[3px]';
  }
}

function sortTasksForDate(tasks: Task[], iso: string, todayIso: string): Task[] {
  return [...tasks].sort((a, b) => {
    const aOver = isTaskOverdueOnDate(a, todayIso) ? 0 : 1;
    const bOver = isTaskOverdueOnDate(b, todayIso) ? 0 : 1;
    if (aOver !== bOver) return aOver - bOver;

    const aRole = ROLE_ORDER[getTaskDateRole(a, iso)];
    const bRole = ROLE_ORDER[getTaskDateRole(b, iso)];
    if (aRole !== bRole) return aRole - bRole;

    const dCmp = a.deadline.localeCompare(b.deadline);
    if (dCmp !== 0) return dCmp;
    return a.title.localeCompare(b.title);
  });
}

function CalendarLoadingSkeleton() {
  return (
    <div className="flex flex-col gap-gutter-lg" aria-label="Loading calendar">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="surface-card rounded-md p-gutter-md h-[96px] skeleton-shimmer" />
        ))}
      </div>
      <div className="surface-card rounded-md p-gutter-md h-[108px] skeleton-shimmer" />
      <div className="surface-card rounded-md overflow-hidden">
        <div className="grid grid-cols-7 border-b border-outline-variant/60">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="h-9 p-2 skeleton-shimmer border-r last:border-r-0 border-outline-variant/40" />
          ))}
        </div>
        <div className="grid grid-cols-7">
          {Array.from({ length: 35 }).map((_, i) => (
            <div
              key={i}
              className="h-24 md:h-28 p-2 border-b border-r border-outline-variant/40 skeleton-shimmer"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function CalendarPage() {
  const { profile, authReady, isAdmin } = useAuth();
  const todayIso = useMemo(() => getTodayInTimezone(DEFAULT_TIMEZONE), []);
  const weekdayLabels = useMemo(() => getWeekdayLabels(), []);

  const [view, setView] = useState<CalendarViewMode>('month');
  const [anchorIso, setAnchorIso] = useState<string>(todayIso);
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);

  const [statusFilter, setStatusFilter] = useState<CalendarStatusFilter>('All');
  const [volunteerFilter, setVolunteerFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [tasks, setTasks] = useState<Task[]>([]);
  const [volunteers, setVolunteers] = useState<VolunteerInvite[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState<number>(0);

  useEffect(() => {
    if (!authReady || !profile) return;
    let active = true;
    setLoading(true);
    setErrorMsg(null);

    const handleError = (err: Error) => {
      if (!active) return;
      setErrorMsg(formatReadableError(err));
      setLoading(false);
    };

    const unsubTasks = isAdmin
      ? subscribeAllTasks(
          (list) => {
            if (!active) return;
            setTasks(list);
            setErrorMsg(null);
            setLoading(false);
          },
          handleError
        )
      : subscribeMyTasks(
          profile.email,
          (list) => {
            if (!active) return;
            setTasks(list);
            setErrorMsg(null);
            setLoading(false);
          },
          handleError
        );

    const unsubVolunteers = isAdmin
      ? subscribeVolunteers(
          (list) => {
            if (!active) return;
            setVolunteers(list);
          },
          () => {
            // Volunteer dropdown is supplementary; task error handling covers fatal DB issues.
          }
        )
      : null;

    return () => {
      active = false;
      unsubTasks();
      unsubVolunteers?.();
    };
  }, [authReady, profile, isAdmin, retryKey]);

  const volunteerOptions = useMemo(() => {
    if (!isAdmin) return [];
    const map = new Map<string, string>();
    for (const v of volunteers) {
      map.set(v.email.toLowerCase(), v.name);
    }
    for (const t of tasks) {
      const email = t.assignedToEmail.toLowerCase();
      if (email && !map.has(email)) {
        map.set(email, t.assignedToName || email);
      }
    }
    return Array.from(map.entries())
      .map(([email, name]) => ({ email, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [isAdmin, volunteers, tasks]);

  const filteredTasks = useMemo(() => {
    const queryLower = isAdmin ? searchQuery.trim().toLowerCase() : '';
    const volLower = isAdmin && volunteerFilter !== 'All' ? volunteerFilter.toLowerCase() : '';

    return tasks.filter((task) => {
      if (statusFilter === 'Overdue') {
        if (!isTaskOverdueOnDate(task, todayIso)) return false;
      } else if (statusFilter !== 'All' && task.status !== statusFilter) {
        return false;
      }

      if (volLower && task.assignedToEmail.toLowerCase() !== volLower) {
        return false;
      }

      if (queryLower && !task.title.toLowerCase().includes(queryLower)) {
        return false;
      }

      return true;
    });
  }, [tasks, isAdmin, searchQuery, volunteerFilter, statusFilter, todayIso]);

  const visibleRange = useMemo(() => getDateRangeForView(view, anchorIso), [view, anchorIso]);
  const periodHeading = useMemo(() => getPeriodHeading(view, anchorIso), [view, anchorIso]);

  const periodTasks = useMemo(
    () =>
      filteredTasks.filter((task) =>
        doesTaskOverlapRange(task, visibleRange.start, visibleRange.end)
      ),
    [filteredTasks, visibleRange]
  );

  const summaryStats = useMemo(() => {
    let upcoming = 0;
    let completed = 0;
    let overdue = 0;

    for (const task of periodTasks) {
      if (task.status === 'Completed') {
        completed += 1;
      } else if (isTaskOverdueOnDate(task, todayIso)) {
        overdue += 1;
      } else if (task.status !== 'On Hold' && task.deadline >= todayIso) {
        upcoming += 1;
      }
    }

    return {
      total: periodTasks.length,
      upcoming,
      completed,
      overdue,
    };
  }, [periodTasks, todayIso]);

  const monthCells = useMemo(() => getMonthGrid(anchorIso), [anchorIso]);
  const weekDates = useMemo(() => getWeekDates(anchorIso), [anchorIso]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    const datesToBuild =
      view === 'month'
        ? monthCells.map((c) => c.iso)
        : view === 'week'
        ? weekDates
        : [anchorIso];

    for (const iso of datesToBuild) {
      const matching = filteredTasks.filter((task) => doesTaskOverlapDate(task, iso));
      if (matching.length > 0) {
        map.set(iso, sortTasksForDate(matching, iso, todayIso));
      }
    }
    return map;
  }, [view, monthCells, weekDates, anchorIso, filteredTasks, todayIso]);

  const selectedDayTasks = useMemo(() => {
    const existing = tasksByDate.get(selectedDate);
    if (existing) return existing;
    return sortTasksForDate(
      filteredTasks.filter((task) => doesTaskOverlapDate(task, selectedDate)),
      selectedDate,
      todayIso
    );
  }, [tasksByDate, filteredTasks, selectedDate, todayIso]);

  const hasActiveFilters =
    statusFilter !== 'All' || (isAdmin && (volunteerFilter !== 'All' || searchQuery.trim() !== ''));

  const handleClearFilters = () => {
    setStatusFilter('All');
    setVolunteerFilter('All');
    setSearchQuery('');
  };

  const handleViewChange = (nextView: CalendarViewMode) => {
    setView(nextView);
    if (nextView === 'day' || nextView === 'week') {
      setAnchorIso(selectedDate);
    }
  };

  const handleStep = (delta: number) => {
    const nextAnchor = stepAnchorDate(view, anchorIso, delta);
    setAnchorIso(nextAnchor);

    if (view === 'day' || view === 'week') {
      setSelectedDate(nextAnchor);
      return;
    }

    const nextParts = parseIsoParts(nextAnchor);
    const selParts = parseIsoParts(selectedDate);
    const todayParts = parseIsoParts(todayIso);
    if (
      nextParts &&
      (!selParts || selParts.year !== nextParts.year || selParts.month !== nextParts.month)
    ) {
      if (todayParts && todayParts.year === nextParts.year && todayParts.month === nextParts.month) {
        setSelectedDate(todayIso);
      } else {
        setSelectedDate(
          `${String(nextParts.year).padStart(4, '0')}-${String(nextParts.month).padStart(2, '0')}-01`
        );
      }
    }
  };

  const handleToday = () => {
    setAnchorIso(todayIso);
    setSelectedDate(todayIso);
  };

  const handleOpenDay = (iso: string) => {
    setSelectedDate(iso);
    setAnchorIso(iso);
    setView('day');
  };

  const handleRetry = () => {
    setErrorMsg(null);
    setLoading(true);
    setRetryKey((k) => k + 1);
  };

  const createTaskHref = `/tasks/new?date=${encodeURIComponent(
    view === 'day' ? anchorIso : selectedDate
  )}`;

  const selectedDayHeading = useMemo(() => getPeriodHeading('day', selectedDate), [selectedDate]);

  return (
    <AppLayout
      maxWidthClass="max-w-7xl"
      mobileHeaderAction={
        isAdmin ? (
          <Link
            to={createTaskHref}
            aria-label="Create task"
            className="btn-primary inline-flex items-center justify-center w-9 h-9 rounded-sm shrink-0"
          >
            <Plus size={18} aria-hidden="true" />
          </Link>
        ) : undefined
      }
    >
      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs min-w-0">
          <div className="flex items-center gap-gutter-sm">
            <h1 className="font-headline text-headline-md lg:text-headline-lg text-on-surface">
              Calendar
            </h1>
          </div>
          <p className="font-body text-body-md text-on-surface-variant">
            {isAdmin
              ? 'View and schedule all Garad Foundation tasks by start date and deadline.'
              : 'Track your assigned tasks across start dates and deadlines.'}
          </p>
        </div>

        {isAdmin && (
          <Link
            to={createTaskHref}
            className="btn-primary hidden sm:inline-flex items-center justify-center gap-gutter-xs min-h-[42px] px-gutter-md py-gutter-xs rounded-sm font-label text-label-lg whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus size={18} aria-hidden="true" />
            <span>Create Task</span>
          </Link>
        )}
      </header>

      {errorMsg && (
        <FeedbackBanner
          variant="error"
          message={errorMsg}
          onDismiss={() => setErrorMsg(null)}
        />
      )}

      {loading ? (
        <CalendarLoadingSkeleton />
      ) : errorMsg && tasks.length === 0 ? (
        <section className="surface-card rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
          <span className="w-12 h-12 rounded-full bg-error-container text-error inline-flex items-center justify-center">
            <AlertTriangle size={24} aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-1 max-w-md">
            <h2 className="font-title text-title-lg text-on-surface">
              Unable to load calendar tasks
            </h2>
            <p className="font-body text-body-md text-on-surface-variant">
              Please check your connection and try again to retrieve the latest task schedule.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRetry}
            className="btn-primary inline-flex items-center justify-center gap-gutter-xs min-h-[42px] px-gutter-lg py-gutter-xs rounded-sm font-label text-label-lg"
          >
            <RefreshCw size={16} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </section>
      ) : (
        <>
          {/* Compact 3D Summary Cards for Visible Period */}
          <section
            aria-label="Period summary"
            className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md"
          >
            <TiltStatCard
              label="Total Tasks"
              value={summaryStats.total}
              icon={ClipboardCheck}
              tone="primary"
              index={0}
              compact
            />
            <TiltStatCard
              label="Upcoming Tasks"
              value={summaryStats.upcoming}
              icon={CalendarClock}
              tone="info"
              index={1}
              compact
            />
            <TiltStatCard
              label="Completed Tasks"
              value={summaryStats.completed}
              icon={CheckCircle2}
              tone="success"
              index={2}
              compact
              valueToneClass="text-success"
            />
            <TiltStatCard
              label="Overdue Tasks"
              value={summaryStats.overdue}
              icon={AlertTriangle}
              tone="danger"
              index={3}
              compact
              valueToneClass="text-error"
            />
          </section>

          {/* Controls Toolbar */}
          <section
            aria-label="Calendar controls"
            className="surface-card rounded-md p-gutter-md flex flex-col gap-gutter-md"
          >
            {/* Navigation & View Switcher */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-xs sm:gap-gutter-sm flex-wrap">
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleStep(-1)}
                    aria-label={`Previous ${view}`}
                    className="btn-secondary btn-press inline-flex items-center justify-center w-9 h-9 rounded-sm text-on-surface"
                  >
                    <ChevronLeft size={18} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={handleToday}
                    className="btn-secondary btn-press inline-flex items-center justify-center h-9 px-gutter-sm rounded-sm font-label text-label-md text-on-surface whitespace-nowrap"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStep(1)}
                    aria-label={`Next ${view}`}
                    className="btn-secondary btn-press inline-flex items-center justify-center w-9 h-9 rounded-sm text-on-surface"
                  >
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </div>

                <h2 className="font-title text-title-lg text-on-surface pl-gutter-xs truncate">
                  {periodHeading}
                </h2>
              </div>

              <div
                role="group"
                aria-label="Calendar view mode"
                className="inline-flex items-center p-1 rounded-sm bg-surface-container-low border border-outline-variant/70 self-start md:self-auto"
              >
                {VIEW_MODES.map((mode) => {
                  const active = view === mode.value;
                  return (
                    <button
                      key={mode.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleViewChange(mode.value)}
                      className={`btn-press min-h-[34px] px-gutter-md rounded-[6px] font-label text-label-md whitespace-nowrap transition-all duration-150 ${
                        active
                          ? 'bg-surface-container-lowest text-primary shadow-[0_1px_3px_rgba(16,42,67,0.12),inset_0_1px_0_rgba(255,255,255,0.9)] border border-outline-variant/60'
                          : 'text-on-surface-variant hover:text-on-surface border border-transparent'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Filters Row */}
            <div className="pt-gutter-sm border-t border-outline-variant/60 flex flex-col gap-gutter-sm">
              <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filter by task status">
                {STATUS_FILTER_OPTIONS.map((option) => {
                  const active = statusFilter === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setStatusFilter(option)}
                      className={`btn-press min-h-[32px] px-2.5 py-1 rounded-sm font-label text-label-sm whitespace-nowrap transition-all duration-150 border ${
                        active
                          ? option === 'Overdue'
                            ? 'bg-error-container text-on-error-container border-error/30 shadow-[0_1px_2px_rgba(186,26,26,0.1)]'
                            : 'bg-primary text-on-primary border-primary shadow-[0_2px_6px_-2px_rgba(0,53,110,0.35)]'
                          : 'bg-surface-container-lowest/70 text-on-surface-variant border-outline-variant/70 hover:bg-surface-container-low hover:text-on-surface'
                      }`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>

              {isAdmin && (
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_220px_auto] gap-gutter-sm items-center">
                  <label className="relative block min-w-0">
                    <span className="sr-only">Search tasks by title</span>
                    <Search
                      size={16}
                      aria-hidden="true"
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search tasks by title..."
                      className="input-elevated w-full min-h-[38px] pl-9 pr-gutter-sm py-1.5 rounded-sm font-body text-body-md text-on-surface placeholder:text-on-surface-variant"
                    />
                  </label>

                  <label className="block min-w-0">
                    <span className="sr-only">Filter by volunteer</span>
                    <select
                      value={volunteerFilter}
                      onChange={(e) => setVolunteerFilter(e.target.value)}
                      className="input-elevated w-full min-h-[38px] px-gutter-sm py-1.5 rounded-sm font-body text-body-md text-on-surface"
                    >
                      <option value="All">All volunteers</option>
                      {volunteerOptions.map((opt) => (
                        <option key={opt.email} value={opt.email}>
                          {opt.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="btn-secondary btn-press inline-flex items-center justify-center gap-1 min-h-[38px] px-gutter-sm rounded-sm font-label text-label-md text-on-surface whitespace-nowrap"
                    >
                      <X size={15} aria-hidden="true" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              )}

              {!isAdmin && hasActiveFilters && (
                <div>
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="btn-secondary btn-press inline-flex items-center justify-center gap-1 min-h-[34px] px-gutter-sm rounded-sm font-label text-label-sm text-on-surface whitespace-nowrap"
                  >
                    <X size={14} aria-hidden="true" />
                    <span>Clear filters</span>
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Subtle Legend */}
          <div
            aria-label="Calendar status legend"
            className="flex items-center justify-between gap-gutter-md flex-wrap px-1"
          >
            <div className="flex items-center gap-x-gutter-md gap-y-1.5 flex-wrap">
              {LEGEND_ITEMS.map((item) => (
                <div key={item.label} className="inline-flex items-center gap-1.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${item.dotClass}`}
                    aria-hidden="true"
                  />
                  <span className="font-label text-label-sm text-on-surface-variant">
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              Timezone: {DEFAULT_TIMEZONE}
            </p>
          </div>

          {/* Active Calendar View Container */}
          <div key={`${view}-${anchorIso}`} className="animate-panel-enter flex flex-col gap-gutter-md">
            {/* Empty banner for Month/Week when no tasks overlap visible period */}
            {periodTasks.length === 0 && view !== 'day' && (
              <div className="surface-card rounded-md px-gutter-lg py-gutter-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <span className="w-9 h-9 rounded-sm bg-surface-container text-on-surface-variant inline-flex items-center justify-center shrink-0">
                    <CalendarDays size={18} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-title text-title-md text-on-surface">
                      No tasks scheduled for this period.
                    </p>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      {hasActiveFilters
                        ? 'Try clearing or adjusting your filters to view other tasks.'
                        : isAdmin
                        ? 'Click any date or use Create Task to schedule work for this period.'
                        : 'Tasks assigned to you in this period will appear automatically.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-gutter-xs shrink-0">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="btn-secondary btn-press min-h-[36px] px-gutter-sm rounded-sm font-label text-label-md text-on-surface whitespace-nowrap"
                    >
                      Clear Filters
                    </button>
                  )}
                  {isAdmin && (
                    <Link
                      to={createTaskHref}
                      className="btn-primary inline-flex items-center gap-1 min-h-[36px] px-gutter-sm rounded-sm font-label text-label-md whitespace-nowrap"
                    >
                      <Plus size={15} aria-hidden="true" />
                      <span>Create Task</span>
                    </Link>
                  )}
                </div>
              </div>
            )}

            {/* MONTH VIEW */}
            {view === 'month' && (
              <>
                {/* Desktop & Tablet 7-Column Grid */}
                <section
                  aria-label={`${periodHeading} month calendar`}
                  className="hidden md:block surface-card rounded-md overflow-hidden"
                >
                  <div className="grid grid-cols-7 bg-surface-container-low/80 border-b border-outline-variant/70">
                    {weekdayLabels.map((label) => (
                      <div
                        key={label}
                        className="px-gutter-sm py-2.5 text-center font-label text-label-sm text-on-surface-variant uppercase tracking-wide border-r last:border-r-0 border-outline-variant/40"
                      >
                        {label}
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7">
                    {monthCells.map((cell, idx) => {
                      const dayTasks = tasksByDate.get(cell.iso) ?? [];
                      const isToday = cell.iso === todayIso;
                      const isSelected = cell.iso === selectedDate;
                      const visibleChips = dayTasks.slice(0, 3);
                      const remainingCount = dayTasks.length - visibleChips.length;
                      const isRightEdge = (idx + 1) % 7 === 0;

                      return (
                        <div
                          key={cell.iso}
                          role="gridcell"
                          aria-current={isToday ? 'date' : undefined}
                          onClick={() => setSelectedDate(cell.iso)}
                          className={`group min-h-[116px] lg:min-h-[132px] p-1.5 flex flex-col gap-1 border-b border-outline-variant/50 transition-colors cursor-pointer ${
                            isRightEdge ? '' : 'border-r'
                          } ${
                            isSelected
                              ? 'bg-primary-container/25 ring-1 ring-inset ring-primary/35'
                              : cell.inCurrentMonth
                              ? 'bg-surface-container-lowest hover:bg-surface-container-low/45'
                              : 'bg-surface-container-low/45 text-on-surface-variant/70 hover:bg-surface-container-low/75'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 px-0.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedDate(cell.iso);
                              }}
                              aria-label={`Select ${formatDisplayDate(cell.iso)}`}
                              className={`inline-flex items-center justify-center w-7 h-7 rounded-full font-label text-label-md tabular-nums transition-colors ${
                                isToday
                                  ? 'bg-primary text-on-primary shadow-[0_2px_6px_-1px_rgba(0,53,110,0.4)]'
                                  : cell.inCurrentMonth
                                  ? 'text-on-surface hover:bg-surface-container'
                                  : 'text-on-surface-variant/65 hover:bg-surface-container'
                              }`}
                            >
                              {cell.day}
                            </button>

                            {isAdmin && (
                              <Link
                                to={`/tasks/new?date=${cell.iso}`}
                                onClick={(e) => e.stopPropagation()}
                                aria-label={`Create task on ${formatDisplayDate(cell.iso)}`}
                                title={`Create task on ${formatDisplayDate(cell.iso)}`}
                                className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity inline-flex items-center justify-center w-6 h-6 rounded-[6px] text-on-surface-variant hover:text-primary hover:bg-primary-container/70"
                              >
                                <Plus size={14} aria-hidden="true" />
                              </Link>
                            )}
                          </div>

                          <div className="flex flex-col gap-1 min-w-0">
                            {visibleChips.map((task) => {
                              const role = getTaskDateRole(task, cell.iso);
                              const style = getCalendarTaskStyle(task, todayIso);
                              const roleLabel = getRoleLabel(role);
                              return (
                                <Link
                                  key={`${cell.iso}-${task.taskId}`}
                                  to={`/tasks/${task.taskId}`}
                                  onClick={(e) => e.stopPropagation()}
                                  title={`${task.title} (${style.label}${
                                    roleLabel ? ` · ${roleLabel}` : ''
                                  } · ${formatDisplayDate(task.startDate)} – ${formatDisplayDate(
                                    task.deadline
                                  )})`}
                                  className={`flex items-center gap-1 px-1.5 py-1 border text-[11px] leading-tight transition-all duration-150 hover:shadow-sm min-w-0 ${style.chip} ${getChipShapeClasses(
                                    role
                                  )}`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`}
                                    aria-hidden="true"
                                  />
                                  {role === 'start' && (
                                    <span className="font-semibold shrink-0 uppercase text-[9px] tracking-wide opacity-80">
                                      S
                                    </span>
                                  )}
                                  {role === 'end' && (
                                    <span className="font-semibold shrink-0 uppercase text-[9px] tracking-wide opacity-80">
                                      Due
                                    </span>
                                  )}
                                  <span className="truncate font-label">{task.title}</span>
                                </Link>
                              );
                            })}

                            {remainingCount > 0 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenDay(cell.iso);
                                }}
                                className="self-start px-1.5 py-0.5 rounded-[4px] font-label text-[11px] text-primary hover:bg-primary-container/60 transition-colors tabular-nums"
                              >
                                +{remainingCount} more
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Mobile Compact Mini Grid + Selected Day Agenda */}
                <div className="md:hidden flex flex-col gap-gutter-md">
                  <section
                    aria-label={`${periodHeading} mini calendar`}
                    className="surface-card rounded-md p-gutter-sm"
                  >
                    <div className="grid grid-cols-7 mb-1">
                      {weekdayLabels.map((label) => (
                        <div
                          key={label}
                          className="py-1.5 text-center font-label text-[11px] text-on-surface-variant uppercase"
                        >
                          {label.slice(0, 2)}
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-7 gap-y-1">
                      {monthCells.map((cell) => {
                        const dayTasks = tasksByDate.get(cell.iso) ?? [];
                        const isToday = cell.iso === todayIso;
                        const isSelected = cell.iso === selectedDate;
                        const dots = dayTasks.slice(0, 3);

                        return (
                          <button
                            key={cell.iso}
                            type="button"
                            onClick={() => setSelectedDate(cell.iso)}
                            aria-current={isToday ? 'date' : undefined}
                            aria-pressed={isSelected}
                            aria-label={`${formatDisplayDate(cell.iso)}, ${dayTasks.length} ${
                              dayTasks.length === 1 ? 'task' : 'tasks'
                            }`}
                            className={`flex flex-col items-center justify-start gap-1 py-1.5 min-h-[48px] rounded-sm transition-colors ${
                              isSelected
                                ? 'bg-primary-container/70 ring-1 ring-primary/40'
                                : 'hover:bg-surface-container-low'
                            }`}
                          >
                            <span
                              className={`inline-flex items-center justify-center w-7 h-7 rounded-full font-label text-label-md tabular-nums ${
                                isToday
                                  ? 'bg-primary text-on-primary'
                                  : isSelected
                                  ? 'text-primary font-semibold'
                                  : cell.inCurrentMonth
                                  ? 'text-on-surface'
                                  : 'text-on-surface-variant/55'
                              }`}
                            >
                              {cell.day}
                            </span>

                            <span className="flex items-center justify-center gap-0.5 h-2">
                              {dots.map((task) => {
                                const style = getCalendarTaskStyle(task, todayIso);
                                return (
                                  <span
                                    key={task.taskId}
                                    className={`w-1.5 h-1.5 rounded-full ${style.dot}`}
                                    aria-hidden="true"
                                  />
                                );
                              })}
                              {dayTasks.length > 3 && (
                                <span className="text-[9px] leading-none font-label text-on-surface-variant">
                                  +
                                </span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Selected Day Agenda */}
                  <section
                    aria-label={`Tasks on ${selectedDayHeading}`}
                    className="flex flex-col gap-gutter-sm"
                  >
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <div className="min-w-0">
                        <h3 className="font-title text-title-md text-on-surface truncate">
                          {selectedDayHeading}
                        </h3>
                        <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                          {selectedDayTasks.length}{' '}
                          {selectedDayTasks.length === 1 ? 'task' : 'tasks'}
                        </p>
                      </div>

                      {isAdmin && (
                        <Link
                          to={`/tasks/new?date=${selectedDate}`}
                          className="btn-secondary btn-press inline-flex items-center gap-1 min-h-[36px] px-gutter-sm rounded-sm font-label text-label-md text-on-surface whitespace-nowrap shrink-0"
                        >
                          <Plus size={15} aria-hidden="true" />
                          <span>Add</span>
                        </Link>
                      )}
                    </div>

                    {selectedDayTasks.length === 0 ? (
                      <div className="surface-card rounded-md p-gutter-md text-center">
                        <p className="font-body text-body-md text-on-surface-variant">
                          No tasks scheduled for this date.
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-gutter-sm">
                        {selectedDayTasks.map((task) => {
                          const role = getTaskDateRole(task, selectedDate);
                          const roleLabel = getRoleLabel(role);
                          const overdue = isTaskOverdueOnDate(task, todayIso);
                          const dueSoon = !overdue && isTaskDueSoonOnDate(task, todayIso);
                          const style = getCalendarTaskStyle(task, todayIso);

                          return (
                            <Link
                              key={task.taskId}
                              to={`/tasks/${task.taskId}`}
                              className="surface-card surface-card-interactive rounded-md p-gutter-md flex flex-col gap-gutter-xs"
                            >
                              <div className="flex items-start justify-between gap-gutter-sm">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${style.dot}`}
                                    aria-hidden="true"
                                  />
                                  <h4 className="font-title text-title-md text-on-surface truncate">
                                    {task.title}
                                  </h4>
                                </div>
                                {roleLabel && (
                                  <span className="font-label text-[11px] uppercase tracking-wide text-on-surface-variant bg-surface-container px-1.5 py-0.5 rounded-[4px] shrink-0">
                                    {roleLabel}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-gutter-xs flex-wrap">
                                <TaskStatusBadge status={task.status} />
                                {overdue && <OverdueBadge />}
                                {dueSoon && <DueSoonBadge />}
                              </div>

                              <div className="flex items-center justify-between gap-gutter-sm pt-1 text-on-surface-variant font-body text-body-sm">
                                <span className="truncate">{task.assignedToName}</span>
                                <span className="font-mono text-[12px] shrink-0 tabular-nums">
                                  Due {formatDisplayDate(task.deadline)}
                                </span>
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              </>
            )}

            {/* WEEK VIEW */}
            {view === 'week' && (
              <section
                aria-label={`Week of ${periodHeading}`}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-gutter-sm"
              >
                {weekDates.map((iso) => {
                  const label = formatShortDayLabel(iso);
                  const isToday = iso === todayIso;
                  const dayTasks = tasksByDate.get(iso) ?? [];

                  return (
                    <article
                      key={iso}
                      aria-current={isToday ? 'date' : undefined}
                      className={`surface-card rounded-md p-gutter-sm flex flex-col gap-gutter-sm min-h-[168px] ${
                        isToday ? 'ring-1 ring-primary/40 bg-primary-container/15' : ''
                      }`}
                    >
                      <header className="flex items-center justify-between gap-1 pb-2 border-b border-outline-variant/60">
                        <button
                          type="button"
                          onClick={() => handleOpenDay(iso)}
                          className="flex items-center gap-2 text-left min-w-0 group"
                        >
                          <span
                            className={`inline-flex items-center justify-center w-8 h-8 rounded-full font-label text-label-md tabular-nums shrink-0 ${
                              isToday
                                ? 'bg-primary text-on-primary shadow-[0_2px_6px_-1px_rgba(0,53,110,0.4)]'
                                : 'bg-surface-container-low text-on-surface group-hover:bg-primary-container/60'
                            }`}
                          >
                            {label.day}
                          </span>
                          <span className="flex flex-col min-w-0">
                            <span className="font-label text-label-sm text-on-surface-variant uppercase">
                              {label.weekday}
                            </span>
                            <span className="font-body text-[12px] text-on-surface-variant leading-tight">
                              {label.month}
                            </span>
                          </span>
                        </button>

                        {isAdmin && (
                          <Link
                            to={`/tasks/new?date=${iso}`}
                            aria-label={`Create task on ${formatDisplayDate(iso)}`}
                            className="inline-flex items-center justify-center w-7 h-7 rounded-[6px] text-on-surface-variant hover:text-primary hover:bg-primary-container/70 transition-colors shrink-0"
                          >
                            <Plus size={15} aria-hidden="true" />
                          </Link>
                        )}
                      </header>

                      {dayTasks.length === 0 ? (
                        <p className="font-body text-body-sm text-on-surface-variant/80 py-2">
                          No tasks
                        </p>
                      ) : (
                        <div className="flex flex-col gap-1.5">
                          {dayTasks.map((task) => {
                            const role = getTaskDateRole(task, iso);
                            const roleLabel = getRoleLabel(role);
                            const style = getCalendarTaskStyle(task, todayIso);
                            const overdue = isTaskOverdueOnDate(task, todayIso);

                            return (
                              <Link
                                key={`${iso}-${task.taskId}`}
                                to={`/tasks/${task.taskId}`}
                                className={`flex flex-col gap-1 p-2 border rounded-[6px] transition-all duration-150 hover:shadow-sm ${style.chip} ${getChipShapeClasses(
                                  role
                                )}`}
                              >
                                <div className="flex items-start justify-between gap-1">
                                  <span className="font-label text-[12px] leading-snug line-clamp-2">
                                    {task.title}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-1 text-[11px] opacity-85">
                                  <span className="truncate">{task.assignedToName}</span>
                                  <span className="font-label uppercase text-[9px] tracking-wide shrink-0">
                                    {overdue ? 'Overdue' : roleLabel ?? 'Day'}
                                  </span>
                                </div>
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </article>
                  );
                })}
              </section>
            )}

            {/* DAY VIEW */}
            {view === 'day' && (
              <section
                aria-label={`Agenda for ${periodHeading}`}
                className="flex flex-col gap-gutter-md"
              >
                <div className="surface-card rounded-md p-gutter-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-sm">
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <div className="flex items-center gap-gutter-xs flex-wrap">
                      <h3 className="font-title text-title-lg text-on-surface">{periodHeading}</h3>
                      {anchorIso === todayIso && (
                        <span className="px-2 py-0.5 rounded-sm bg-primary-container text-primary font-label text-label-sm">
                          Today
                        </span>
                      )}
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                      {periodTasks.length} {periodTasks.length === 1 ? 'task' : 'tasks'} scheduled
                    </p>
                  </div>

                  {isAdmin && (
                    <Link
                      to={`/tasks/new?date=${anchorIso}`}
                      className="btn-primary inline-flex items-center justify-center gap-gutter-xs min-h-[38px] px-gutter-md rounded-sm font-label text-label-md whitespace-nowrap self-start sm:self-auto"
                    >
                      <Plus size={16} aria-hidden="true" />
                      <span>Create Task</span>
                    </Link>
                  )}
                </div>

                {periodTasks.length === 0 ? (
                  <div className="surface-card rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
                    <span className="w-11 h-11 rounded-full bg-surface-container text-on-surface-variant inline-flex items-center justify-center">
                      <CalendarDays size={22} aria-hidden="true" />
                    </span>
                    <p className="font-title text-title-md text-on-surface">
                      No tasks scheduled for this period.
                    </p>
                    <p className="font-body text-body-sm text-on-surface-variant max-w-md">
                      {hasActiveFilters
                        ? 'Adjust or clear your active filters to see other tasks.'
                        : isAdmin
                        ? 'Create a task for this date to get started.'
                        : 'Select another day or check Week or Month view to see upcoming tasks.'}
                    </p>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={handleClearFilters}
                        className="btn-secondary btn-press min-h-[38px] px-gutter-md rounded-sm font-label text-label-md text-on-surface mt-1"
                      >
                        Clear Filters
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col gap-gutter-sm">
                    {sortTasksForDate(periodTasks, anchorIso, todayIso).map((task) => {
                      const role = getTaskDateRole(task, anchorIso);
                      const roleLabel = getRoleLabel(role);
                      const bounds = getNormalizedTaskDates(task);
                      const overdue = isTaskOverdueOnDate(task, todayIso);
                      const dueSoon = !overdue && isTaskDueSoonOnDate(task, todayIso);
                      const style = getCalendarTaskStyle(task, todayIso);

                      return (
                        <Link
                          key={task.taskId}
                          to={`/tasks/${task.taskId}`}
                          className="surface-card surface-card-interactive rounded-md p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-sm"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-gutter-sm">
                            <div className="flex items-start gap-gutter-sm min-w-0">
                              <span
                                className={`w-3 h-3 rounded-full mt-1.5 shrink-0 ${style.dot}`}
                                aria-hidden="true"
                              />
                              <div className="flex flex-col gap-1 min-w-0">
                                <h4 className="font-title text-title-lg text-on-surface">
                                  {task.title}
                                </h4>
                                {task.description && (
                                  <p className="font-body text-body-md text-on-surface-variant line-clamp-2">
                                    {task.description}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-gutter-xs flex-wrap shrink-0">
                              {roleLabel && (
                                <span className="px-2 py-0.5 rounded-sm bg-surface-container text-on-surface-variant font-label text-label-sm">
                                  {roleLabel}
                                </span>
                              )}
                              <TaskStatusBadge status={task.status} />
                              {overdue && <OverdueBadge />}
                              {dueSoon && <DueSoonBadge />}
                            </div>
                          </div>

                          <div className="pt-gutter-xs border-t border-outline-variant/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-xs font-body text-body-sm text-on-surface-variant">
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <UserIcon size={15} aria-hidden="true" className="shrink-0" />
                              <span className="truncate text-on-surface font-label">
                                {task.assignedToName}
                              </span>
                              {isAdmin && (
                                <span className="truncate hidden sm:inline">
                                  ({task.assignedToEmail})
                                </span>
                              )}
                            </span>

                            <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums shrink-0">
                              {bounds && bounds.start !== bounds.end
                                ? `${formatDisplayDate(bounds.start)} → ${formatDisplayDate(
                                    bounds.end
                                  )}`
                                : formatDisplayDate(task.deadline)}
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </div>
        </>
      )}
    </AppLayout>
  );
}
