import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Hourglass,
  Search,
  SearchX,
} from 'lucide-react';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { PageLoading } from '../components/LoadingSkeleton';
import { DueSoonBadge, OverdueBadge, TaskStatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { formatReadableError } from '../firebase/config';
import { AppLayout } from '../layouts/AppLayout';
import { subscribeMyTasks, updateTaskProgress } from '../services/firestoreService';
import type { Task, TaskStatus } from '../types';
import { TASK_STATUS_OPTIONS } from '../types';
import {
  FIELD_LIMITS,
  formatDisplayDate,
  isDeadlineApproaching,
  isTaskOverdue,
} from '../utils/validation';

type FilterOption = 'All' | TaskStatus;

const FILTERS: FilterOption[] = ['All', ...TASK_STATUS_OPTIONS];

function QuickUpdateTaskCard({
  task,
  isAdmin,
  onSave,
}: {
  task: Task;
  isAdmin: boolean;
  onSave: (task: Task, nextStatus: TaskStatus, remark: string) => Promise<void>;
}) {
  const [status, setStatus] = useState<TaskStatus>(task.status);
  const [remark, setRemark] = useState(task.remarks || '');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setStatus(task.status);
    setRemark(task.remarks || '');
  }, [task.status, task.remarks]);

  const overdue = isTaskOverdue(task);
  const dueSoon = isDeadlineApproaching(task);
  const locked = !isAdmin && task.status === 'Completed';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice(null);
    setErrorMsg(null);
    setSaving(true);
    try {
      await onSave(task, status, remark);
      setSavedNotice(
        status === 'Completed' && task.status !== 'Completed'
          ? 'Task marked as completed.'
          : 'Progress updated.'
      );
    } catch (error) {
      setErrorMsg(formatReadableError(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
      <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-gutter-sm">
        <div className="flex flex-col gap-gutter-xs min-w-0">
          <Link
            to={`/tasks/${task.taskId}`}
            className="font-headline text-headline-sm text-on-surface hover:text-primary"
          >
            {task.title}
          </Link>
          <p
            className={`font-mono text-mono-sm tabular-nums ${
              overdue ? 'text-error' : 'text-on-surface-variant'
            }`}
          >
            Deadline: {formatDisplayDate(task.deadline)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-xs shrink-0 self-start">
          {overdue && <OverdueBadge />}
          {!overdue && dueSoon && <DueSoonBadge />}
          <TaskStatusBadge status={task.status} />
        </div>
      </header>

      {task.description && (
        <p className="font-body text-body-md text-on-surface-variant">{task.description}</p>
      )}

      {locked ? (
        <div className="pt-gutter-md border-t border-outline-variant flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-sm">
          <p className="font-body text-body-sm text-success">
            This task is completed. Contact an administrator if it needs to be reopened.
          </p>
          <Link
            to={`/tasks/${task.taskId}`}
            className="font-label text-label-md text-primary hover:text-brand-blue-hover whitespace-nowrap"
          >
            View Details
          </Link>
        </div>
      ) : (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="pt-gutter-md border-t border-outline-variant grid grid-cols-1 sm:grid-cols-12 gap-gutter-sm items-end"
        >
          <label className="sm:col-span-3 flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Status</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              className="w-full min-h-[44px] px-gutter-sm py-gutter-xs rounded bg-surface-container-lowest border border-outline-variant text-body-md text-on-surface focus:border-brand-blue focus:ring-2 focus:ring-primary-container focus:outline-none"
            >
              {TASK_STATUS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
          <label className="sm:col-span-7 flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Remark</span>
            <input
              type="text"
              maxLength={FIELD_LIMITS.REMARKS_MAX}
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              placeholder="Add a brief progress note..."
              className="w-full min-h-[44px] px-gutter-md py-gutter-xs rounded bg-surface-container-lowest border border-outline-variant text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-brand-blue focus:ring-2 focus:ring-primary-container focus:outline-none"
            />
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[44px] px-gutter-md py-gutter-sm rounded bg-primary text-on-primary hover:bg-brand-blue-hover disabled:opacity-60 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change"
            >
              {saving ? 'Saving...' : 'Update'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="flex flex-col gap-0.5">
          {savedNotice && (
            <p role="status" className="font-body text-body-sm text-success">
              {savedNotice}
            </p>
          )}
          {errorMsg && (
            <p role="alert" className="font-body text-body-sm text-error">
              {errorMsg}
            </p>
          )}
        </div>
        {!locked && (
          <Link
            to={`/tasks/${task.taskId}`}
            className="font-label text-label-md text-primary hover:text-brand-blue-hover whitespace-nowrap ml-auto"
          >
            View Details
          </Link>
        )}
      </div>
    </article>
  );
}

export function MyTasksPage() {
  const { profile, isAdmin, authReady } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterOption>('All');

  useEffect(() => {
    if (!authReady || !profile) return;

    const unsub = subscribeMyTasks(
      profile.email,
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

  const metrics = useMemo(() => {
    let inProgress = 0;
    let pending = 0;
    let completed = 0;
    for (const t of tasks) {
      if (t.status === 'In Progress') inProgress += 1;
      if (t.status === 'Pending') pending += 1;
      if (t.status === 'Completed') completed += 1;
    }
    return { total: tasks.length, inProgress, pending, completed };
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((task) => {
      const matchesFilter = activeFilter === 'All' || task.status === activeFilter;
      const matchesQuery =
        !q ||
        task.title.toLowerCase().includes(q) ||
        task.description.toLowerCase().includes(q);
      return matchesFilter && matchesQuery;
    });
  }, [tasks, activeFilter, searchQuery]);

  const handleSave = async (task: Task, nextStatus: TaskStatus, remark: string) => {
    if (!profile) return;
    await updateTaskProgress({
      task,
      status: nextStatus,
      remark,
      actor: profile,
    });
  };

  const firstName = (profile?.name || 'Team Member').split(' ')[0];

  return (
    <AppLayout maxWidthClass="max-w-4xl">
      {loading ? (
        <PageLoading label="Loading your tasks..." />
      ) : (
        <div className="flex flex-col gap-gutter-lg">
          {/* Page Header */}
          <section className="flex flex-col gap-gutter-xs">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <h1 className="font-headline text-headline-md lg:text-headline-lg text-on-surface">
                My Tasks
              </h1>
              <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm">
                {isAdmin ? 'Admin View' : 'Volunteer View'} · {profile?.name}
              </span>
            </div>
            <p className="font-body text-body-md text-on-surface-variant">
              Welcome back, {firstName}. Tasks assigned to you are listed below — update your status or add a quick remark.
            </p>
          </section>

          {errorMsg && (
            <FeedbackBanner
              variant="error"
              message={errorMsg}
              onDismiss={() => setErrorMsg(null)}
            />
          )}

          {/* Volunteer Summary Metrics */}
          <section
            aria-label="Your task summary"
            className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch"
          >
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface-variant">Assigned</span>
                <ClipboardList size={18} className="text-primary" aria-hidden="true" />
              </div>
              <p className="font-display text-display-md-mobile text-on-surface tabular-nums">
                {metrics.total}
              </p>
            </article>
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface-variant">In Progress</span>
                <Hourglass size={18} className="text-brand-blue" aria-hidden="true" />
              </div>
              <p className="font-display text-display-md-mobile text-on-surface tabular-nums">
                {metrics.inProgress}
              </p>
            </article>
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface-variant">Pending</span>
                <Clock size={18} className="text-warning" aria-hidden="true" />
              </div>
              <p className="font-display text-display-md-mobile text-on-surface tabular-nums">
                {metrics.pending}
              </p>
            </article>
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface-variant">Completed</span>
                <CheckCircle2 size={18} className="text-success" aria-hidden="true" />
              </div>
              <p className="font-display text-display-md-mobile text-on-surface tabular-nums">
                {metrics.completed}
              </p>
            </article>
          </section>

          {/* Search & Filters */}
          {tasks.length > 0 && (
            <section className="flex flex-col gap-gutter-sm">
              <div className="max-w-md w-full">
                <label className="relative flex items-center">
                  <span className="sr-only">Search your tasks</span>
                  <Search
                    size={18}
                    className="text-on-surface-variant absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search your assigned tasks..."
                    className="w-full min-h-[44px] pl-10 pr-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-brand-blue focus:ring-2 focus:ring-primary-container focus:outline-none"
                  />
                </label>
              </div>
              <div
                role="group"
                aria-label="Filter your tasks by status"
                className="flex flex-wrap items-center gap-gutter-sm"
              >
                {FILTERS.map((opt) => {
                  const active = activeFilter === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setActiveFilter(opt)}
                      className={`min-h-[36px] px-gutter-md py-gutter-xs rounded-full font-label text-label-md whitespace-nowrap transition-colors duration-state-change ${
                        active
                          ? 'bg-primary text-on-primary'
                          : 'bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:bg-surface-container-low'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Task Cards */}
          {filteredTasks.length === 0 ? (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
              <SearchX size={28} className="text-on-surface-variant" aria-hidden="true" />
              <p className="font-title text-title-md text-on-surface">
                {tasks.length === 0 ? 'No tasks assigned yet.' : 'No matching tasks'}
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                {tasks.length === 0
                  ? 'When an administrator assigns a task to your email, it will appear here.'
                  : 'Try clearing your search or selecting another status filter.'}
              </p>
            </div>
          ) : (
            <section className="flex flex-col gap-gutter-md" aria-label="Assigned tasks">
              {filteredTasks.map((task) => (
                <QuickUpdateTaskCard
                  key={task.taskId}
                  task={task}
                  isAdmin={isAdmin}
                  onSave={handleSave}
                />
              ))}
            </section>
          )}
        </div>
      )}
    </AppLayout>
  );
}
