import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Hourglass,
  Plus,
} from 'lucide-react';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { PageLoading } from '../components/LoadingSkeleton';
import { DueSoonBadge, OverdueBadge, TaskStatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { formatReadableError } from '../firebase/config';
import { AppLayout } from '../layouts/AppLayout';
import { subscribeAllTasks, subscribeVolunteers } from '../services/firestoreService';
import { loadSampleFoundationData } from '../services/sampleDataService';
import type { Task, VolunteerInvite } from '../types';
import { formatDisplayDate, isDeadlineApproaching, isTaskOverdue } from '../utils/validation';

export function AdminDashboardPage() {
  const { profile, authReady } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [volunteers, setVolunteers] = useState<VolunteerInvite[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    if (!authReady || !profile) return;

    const unsubTasks = subscribeAllTasks(
      (data) => {
        setTasks(data);
        setLoadingTasks(false);
      },
      (err) => {
        setErrorMsg(formatReadableError(err));
        setLoadingTasks(false);
      }
    );

    const unsubVols = subscribeVolunteers(
      (data) => setVolunteers(data),
      (err) => setErrorMsg(formatReadableError(err))
    );

    return () => {
      unsubTasks();
      unsubVols();
    };
  }, [authReady, profile]);

  const metrics = useMemo(() => {
    let completed = 0;
    let inProgress = 0;
    let overdue = 0;
    for (const task of tasks) {
      if (task.status === 'Completed') completed += 1;
      if (task.status === 'In Progress') inProgress += 1;
      if (isTaskOverdue(task)) overdue += 1;
    }
    return {
      total: tasks.length,
      completed,
      inProgress,
      overdue,
    };
  }, [tasks]);

  const recentTasks = useMemo(() => tasks.slice(0, 6), [tasks]);

  const volunteerProgress = useMemo(() => {
    const map = new Map<string, { name: string; total: number; completed: number }>();

    for (const v of volunteers) {
      if (!v.active) continue;
      map.set(v.email.toLowerCase(), { name: v.name, total: 0, completed: 0 });
    }

    for (const t of tasks) {
      const key = t.assignedToEmail.toLowerCase();
      const entry = map.get(key) ?? { name: t.assignedToName, total: 0, completed: 0 };
      entry.total += 1;
      if (t.status === 'Completed') entry.completed += 1;
      map.set(key, entry);
    }

    return Array.from(map.values())
      .filter((item) => item.total > 0 || volunteers.length <= 6)
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
      .slice(0, 6);
  }, [tasks, volunteers]);

  const firstName = (profile?.name || 'Admin').split(' ')[0];

  const handleLoadSamples = async () => {
    if (!profile) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSeeding(true);
    try {
      await loadSampleFoundationData(profile);
      setSuccessMsg('Sample Garad Foundation tasks and volunteer invites added.');
    } catch (error) {
      setErrorMsg(formatReadableError(error));
    } finally {
      setSeeding(false);
    }
  };

  return (
    <AppLayout maxWidthClass="max-w-6xl">
      {loadingTasks ? (
        <PageLoading label="Loading dashboard..." />
      ) : (
        <div className="flex flex-col gap-gutter-xl">
          {/* Page Header */}
          <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <h1 className="font-headline text-headline-md lg:text-headline-lg text-on-surface">
                Welcome back, {firstName}
              </h1>
              <p className="font-body text-body-md text-on-surface-variant">
                Here is an overview of Garad Foundation&apos;s active tasks and volunteer progress.
              </p>
            </div>
            <Link
              to="/tasks/new"
              className="inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-md py-gutter-sm rounded bg-primary text-on-primary hover:bg-brand-blue-hover font-label text-label-lg whitespace-nowrap shrink-0 self-start sm:self-auto transition-colors duration-state-change"
            >
              <Plus size={20} aria-hidden="true" />
              <span>Add New Task</span>
            </Link>
          </section>

          {errorMsg && (
            <FeedbackBanner
              variant="error"
              message={errorMsg}
              onDismiss={() => setErrorMsg(null)}
            />
          )}

          {successMsg && (
            <FeedbackBanner
              variant="success"
              message={successMsg}
              onDismiss={() => setSuccessMsg(null)}
            />
          )}

          {/* Four Compact Summary Cards */}
          <section
            aria-label="Task summary metrics"
            className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch"
          >
            <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col justify-between gap-gutter-sm">
              <header className="flex items-center justify-between gap-gutter-xs">
                <h2 className="font-label text-label-md text-on-surface-variant">Total Tasks</h2>
                <ClipboardList size={20} className="text-primary shrink-0" aria-hidden="true" />
              </header>
              <p className="font-display text-display-md-mobile lg:text-display-md text-on-surface tabular-nums">
                {metrics.total}
              </p>
            </article>

            <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col justify-between gap-gutter-sm">
              <header className="flex items-center justify-between gap-gutter-xs">
                <h2 className="font-label text-label-md text-on-surface-variant">Completed</h2>
                <CheckCircle2 size={20} className="text-success shrink-0" aria-hidden="true" />
              </header>
              <p className="font-display text-display-md-mobile lg:text-display-md text-on-surface tabular-nums">
                {metrics.completed}
              </p>
            </article>

            <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col justify-between gap-gutter-sm">
              <header className="flex items-center justify-between gap-gutter-xs">
                <h2 className="font-label text-label-md text-on-surface-variant">In Progress</h2>
                <Hourglass size={20} className="text-brand-blue shrink-0" aria-hidden="true" />
              </header>
              <p className="font-display text-display-md-mobile lg:text-display-md text-on-surface tabular-nums">
                {metrics.inProgress}
              </p>
            </article>

            <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col justify-between gap-gutter-sm">
              <header className="flex items-center justify-between gap-gutter-xs">
                <h2 className="font-label text-label-md text-on-surface-variant">Overdue</h2>
                <Clock size={20} className="text-error shrink-0" aria-hidden="true" />
              </header>
              <p
                className={`font-display text-display-md-mobile lg:text-display-md tabular-nums ${
                  metrics.overdue > 0 ? 'text-error' : 'text-on-surface'
                }`}
              >
                {metrics.overdue}
              </p>
            </article>
          </section>

          {/* Empty State with Optional Sample Loader */}
          {tasks.length === 0 ? (
            <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
              <ClipboardList size={32} className="text-on-surface-variant" aria-hidden="true" />
              <div className="flex flex-col gap-gutter-xs max-w-md">
                <h2 className="font-headline text-headline-sm text-on-surface">
                  No tasks created yet
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Start by inviting volunteers and creating your first task, or load the development sample tasks to explore the workspace.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-gutter-sm">
                <Link
                  to="/tasks/new"
                  className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary hover:bg-brand-blue-hover font-label text-label-lg transition-colors duration-state-change"
                >
                  <Plus size={18} aria-hidden="true" />
                  <span>Add First Task</span>
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLoadSamples()}
                  disabled={seeding}
                  className="inline-flex items-center justify-center min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low disabled:opacity-60 font-label text-label-lg transition-colors duration-state-change"
                >
                  {seeding ? 'Loading samples...' : 'Load Sample Data'}
                </button>
              </div>
            </section>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
              {/* Recent Tasks */}
              <section className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden">
                <header className="px-gutter-lg py-gutter-md border-b border-outline-variant flex items-center justify-between gap-gutter-sm">
                  <h2 className="font-headline text-headline-sm text-on-surface">Recent Tasks</h2>
                  <Link
                    to="/tasks"
                    className="font-label text-label-md text-primary hover:text-brand-blue-hover whitespace-nowrap"
                  >
                    View all
                  </Link>
                </header>

                <div className="divide-y divide-outline-variant">
                  {recentTasks.map((task) => {
                    const overdue = isTaskOverdue(task);
                    const dueSoon = isDeadlineApproaching(task);
                    return (
                      <Link
                        key={task.taskId}
                        to={`/tasks/${task.taskId}`}
                        className="block px-gutter-lg py-gutter-md hover:bg-surface-container-low transition-colors duration-state-change"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-sm">
                          <div className="flex flex-col gap-gutter-xs min-w-0">
                            <span className="font-title text-title-md text-on-surface truncate">
                              {task.title}
                            </span>
                            <div className="flex flex-wrap items-center gap-gutter-xs text-on-surface-variant">
                              <span className="font-body text-body-sm">
                                {task.assignedToName}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`font-mono text-mono-sm tabular-nums ${
                                  overdue ? 'text-error' : 'text-on-surface-variant'
                                }`}
                              >
                                {formatDisplayDate(task.deadline)}
                              </span>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-gutter-xs shrink-0">
                            {overdue && <OverdueBadge />}
                            {!overdue && dueSoon && <DueSoonBadge />}
                            <TaskStatusBadge status={task.status} />
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>

              {/* Volunteer Progress Overview */}
              <section className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden">
                <header className="px-gutter-lg py-gutter-md border-b border-outline-variant flex items-center justify-between gap-gutter-sm">
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Volunteer Progress
                  </h2>
                  <Link
                    to="/volunteers"
                    className="font-label text-label-md text-primary hover:text-brand-blue-hover whitespace-nowrap"
                  >
                    Directory
                  </Link>
                </header>

                {volunteerProgress.length === 0 ? (
                  <div className="p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
                    <p className="font-body text-body-sm text-on-surface-variant">
                      No volunteers added yet.
                    </p>
                    <Link
                      to="/volunteers"
                      className="font-label text-label-md text-primary hover:text-brand-blue-hover"
                    >
                      Add volunteer
                    </Link>
                  </div>
                ) : (
                  <div className="p-gutter-lg flex flex-col gap-gutter-md">
                    {volunteerProgress.map((item) => {
                      const pct =
                        item.total > 0 ? Math.round((item.completed / item.total) * 100) : 0;
                      const barColor = pct >= 60 ? 'bg-success' : 'bg-primary';
                      return (
                        <div key={item.name} className="flex flex-col gap-gutter-xs">
                          <div className="flex items-center justify-between gap-gutter-sm">
                            <span className="font-label text-label-lg text-on-surface truncate">
                              {item.name}
                            </span>
                            <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums shrink-0">
                              {item.completed} / {item.total} completed
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-surface-container-low overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColor} transition-all duration-surface-enter`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      )}
    </AppLayout>
  );
}
