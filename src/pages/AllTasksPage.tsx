import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, Plus, Search, SearchX, X } from 'lucide-react';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { PageLoading } from '../components/LoadingSkeleton';
import { DueSoonBadge, OverdueBadge, TaskStatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { formatReadableError } from '../firebase/config';
import { AppLayout } from '../layouts/AppLayout';
import { subscribeAllTasks } from '../services/firestoreService';
import type { Task, TaskStatus } from '../types';
import { TASK_STATUS_OPTIONS } from '../types';
import { formatDisplayDate, isDeadlineApproaching, isTaskOverdue } from '../utils/validation';

type FilterOption = 'All' | TaskStatus | 'Overdue';

const FILTER_OPTIONS: FilterOption[] = ['All', ...TASK_STATUS_OPTIONS, 'Overdue'];

export function AllTasksPage() {
  const { profile, authReady } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const volunteerFilter = (searchParams.get('volunteer') || '').trim().toLowerCase();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterOption>('All');

  useEffect(() => {
    if (!authReady || !profile) return;

    const unsub = subscribeAllTasks(
      (data) => {
        setTasks(data);
        setLoading(false);
      },
      (err) => {
        setErrorMsg(formatReadableError(err));
        setLoading(false);
      }
    );

    return () => unsub();
  }, [authReady, profile]);

  const scopedTasks = useMemo(() => {
    if (!volunteerFilter) return tasks;
    return tasks.filter((t) => t.assignedToEmail.toLowerCase() === volunteerFilter);
  }, [tasks, volunteerFilter]);

  const filteredVolunteerName = useMemo(() => {
    if (!volunteerFilter) return '';
    return scopedTasks[0]?.assignedToName || volunteerFilter;
  }, [volunteerFilter, scopedTasks]);

  const counts = useMemo(() => {
    const result: Record<FilterOption, number> = {
      All: scopedTasks.length,
      'Not Started': 0,
      'In Progress': 0,
      Pending: 0,
      Completed: 0,
      'On Hold': 0,
      Overdue: 0,
    };
    for (const task of scopedTasks) {
      result[task.status] += 1;
      if (isTaskOverdue(task)) result.Overdue += 1;
    }
    return result;
  }, [scopedTasks]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedTasks.filter((task) => {
      const matchesFilter =
        activeFilter === 'All'
          ? true
          : activeFilter === 'Overdue'
          ? isTaskOverdue(task)
          : task.status === activeFilter;

      const matchesQuery =
        !q ||
        task.title.toLowerCase().includes(q) ||
        task.assignedToName.toLowerCase().includes(q) ||
        task.assignedToEmail.toLowerCase().includes(q);

      return matchesFilter && matchesQuery;
    });
  }, [scopedTasks, activeFilter, searchQuery]);

  const clearVolunteerFilter = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('volunteer');
    setSearchParams(next, { replace: true });
  };

  return (
    <AppLayout maxWidthClass="max-w-6xl">
      {loading ? (
        <PageLoading label="Loading tasks..." />
      ) : (
        <div className="flex flex-col gap-gutter-lg">
          {/* Page Header */}
          <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <h1 className="font-headline text-headline-md lg:text-headline-lg text-on-surface">
                All Tasks
              </h1>
              <p className="font-body text-body-md text-on-surface-variant">
                Track, filter, and open any foundation task.
              </p>
            </div>
            <Link
              to="/tasks/new"
              className="inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-md py-gutter-sm rounded bg-primary text-on-primary hover:bg-brand-blue-hover font-label text-label-lg whitespace-nowrap shrink-0 self-start sm:self-auto transition-colors duration-state-change"
            >
              <Plus size={20} aria-hidden="true" />
              <span>Add Task</span>
            </Link>
          </section>

          {errorMsg && (
            <FeedbackBanner
              variant="error"
              message={errorMsg}
              onDismiss={() => setErrorMsg(null)}
            />
          )}

          {/* Search & Status Filters */}
          <section className="flex flex-col gap-gutter-md">
            {volunteerFilter && (
              <div className="inline-flex items-center self-start gap-gutter-sm px-gutter-md py-gutter-xs rounded-full bg-primary-container text-on-primary-container font-label text-label-md">
                <span>Filtered by volunteer: {filteredVolunteerName}</span>
                <button
                  type="button"
                  onClick={clearVolunteerFilter}
                  aria-label="Clear volunteer filter"
                  className="p-0.5 rounded-full hover:bg-black/10 transition-colors"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            )}

            <div className="max-w-md w-full">
              <label className="flex flex-col gap-gutter-xs w-full">
                <span className="sr-only">Search tasks</span>
                <div className="relative flex items-center">
                  <Search
                    size={18}
                    className="text-on-surface-variant absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by task title or volunteer..."
                    className="w-full min-h-[44px] pl-10 pr-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-brand-blue focus:ring-2 focus:ring-primary-container focus:outline-none transition-colors duration-state-change"
                  />
                </div>
              </label>
            </div>

            <div
              role="group"
              aria-label="Filter by status"
              className="flex flex-wrap items-center gap-gutter-sm"
            >
              {FILTER_OPTIONS.map((option) => {
                const selected = activeFilter === option;
                const count = counts[option];
                return (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setActiveFilter(option)}
                    className={`min-h-[36px] px-gutter-md py-gutter-xs rounded-full font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                      selected
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:bg-surface-container-low'
                    }`}
                  >
                    {option === 'All' ? `All (${count})` : `${option}${count > 0 ? ` (${count})` : ''}`}
                  </button>
                );
              })}
            </div>
          </section>

          {filteredTasks.length === 0 ? (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
              <SearchX size={28} className="text-on-surface-variant" aria-hidden="true" />
              <p className="font-title text-title-md text-on-surface">
                {tasks.length === 0 ? 'No tasks created yet' : 'No matching tasks'}
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                {tasks.length === 0
                  ? 'Create your first task and assign it to a volunteer.'
                  : 'Try clearing your search or selecting another status filter.'}
              </p>
              {(searchQuery || activeFilter !== 'All') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveFilter('All');
                  }}
                  className="mt-gutter-xs min-h-[40px] px-gutter-md py-gutter-xs rounded border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low font-label text-label-md text-on-surface"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Desktop Table View */}
              <section className="hidden lg:block" aria-label="Tasks table">
                <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-surface-container-low border-b border-outline-variant">
                      <tr>
                        <th scope="col" className="px-gutter-lg py-gutter-sm">
                          <span className="font-label text-label-md text-on-surface-variant">
                            Task Title
                          </span>
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm">
                          <span className="font-label text-label-md text-on-surface-variant">
                            Assigned Volunteer
                          </span>
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm">
                          <span className="font-label text-label-md text-on-surface-variant">
                            Deadline
                          </span>
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm">
                          <span className="font-label text-label-md text-on-surface-variant">
                            Status
                          </span>
                        </th>
                        <th scope="col" className="px-gutter-lg py-gutter-sm text-right">
                          <span className="sr-only">Action</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {filteredTasks.map((task) => {
                        const overdue = isTaskOverdue(task);
                        const dueSoon = isDeadlineApproaching(task);
                        return (
                          <tr
                            key={task.taskId}
                            className="hover:bg-surface-container-low transition-colors duration-state-change"
                          >
                            <td className="px-gutter-lg py-gutter-md">
                              <Link
                                to={`/tasks/${task.taskId}`}
                                className="font-title text-title-md text-on-surface hover:text-primary"
                              >
                                {task.title}
                              </Link>
                            </td>
                            <td className="px-gutter-md py-gutter-md">
                              <span className="font-body text-body-md text-on-surface-variant">
                                {task.assignedToName}
                              </span>
                            </td>
                            <td className="px-gutter-md py-gutter-md">
                              <div className="flex flex-wrap items-center gap-gutter-xs">
                                <span
                                  className={`font-mono text-mono-sm tabular-nums ${
                                    overdue ? 'text-error' : 'text-on-surface-variant'
                                  }`}
                                >
                                  {formatDisplayDate(task.deadline)}
                                </span>
                                {overdue && <OverdueBadge />}
                                {!overdue && dueSoon && <DueSoonBadge />}
                              </div>
                            </td>
                            <td className="px-gutter-md py-gutter-md">
                              <TaskStatusBadge status={task.status} />
                            </td>
                            <td className="px-gutter-lg py-gutter-md text-right">
                              <Link
                                to={`/tasks/${task.taskId}`}
                                aria-label={`Open ${task.title}`}
                                className="inline-flex items-center justify-center w-9 h-9 rounded text-on-surface-variant hover:text-primary hover:bg-surface-container"
                              >
                                <ChevronRight size={20} aria-hidden="true" />
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Mobile Stacked Cards View */}
              <section className="lg:hidden flex flex-col gap-gutter-sm" aria-label="Tasks list">
                {filteredTasks.map((task) => {
                  const overdue = isTaskOverdue(task);
                  const dueSoon = isDeadlineApproaching(task);
                  return (
                    <Link
                      key={task.taskId}
                      to={`/tasks/${task.taskId}`}
                      className="block bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md hover:border-brand-blue transition-colors duration-state-change"
                    >
                      <header className="flex items-start justify-between gap-gutter-sm mb-gutter-sm">
                        <h2 className="font-title text-title-md text-on-surface">
                          {task.title}
                        </h2>
                        <ChevronRight
                          size={18}
                          className="text-on-surface-variant shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      </header>
                      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                        <span className="font-body text-body-sm text-on-surface-variant">
                          {task.assignedToName} ·{' '}
                          <span
                            className={`font-mono text-mono-sm tabular-nums ${
                              overdue ? 'text-error' : ''
                            }`}
                          >
                            {formatDisplayDate(task.deadline)}
                          </span>
                        </span>
                        <div className="flex flex-wrap items-center gap-gutter-xs">
                          {overdue && <OverdueBadge />}
                          {!overdue && dueSoon && <DueSoonBadge />}
                          <TaskStatusBadge status={task.status} />
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </section>
            </>
          )}
        </div>
      )}
    </AppLayout>
  );
}
