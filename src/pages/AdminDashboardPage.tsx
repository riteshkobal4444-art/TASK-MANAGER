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
import { TiltStatCard } from '../components/TiltStatCard';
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
              className="btn-primary inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-md py-gutter-sm rounded-sm font-label text-label-lg whitespace-nowrap shrink-0 self-start sm:self-auto"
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

          {/* Four 3D Floating Summary Cards */}
          <section
            aria-label="Task summary metrics"
            className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch"
          >
            <TiltStatCard
              label="Total Tasks"
              value={metrics.total}
              icon={ClipboardList}
              tone="primary"
              index={0}
            />
            <TiltStatCard
              label="Completed"
              value={metrics.completed}
              icon={CheckCircle2}
              tone="success"
              index={1}
            />
            <TiltStatCard
              label="In Progress"
              value={metrics.inProgress}
              icon={Hourglass}
              tone="info"
              index={2}
            />
            <TiltStatCard
              label="Overdue"
              value={metrics.overdue}
              icon={Clock}
              tone="danger"
              index={3}
              valueToneClass={metrics.overdue > 0 ? 'text-error' : 'text-on-surface'}
            />
          </section>

          {/* Empty State with Optional Sample Loader */}
          {tasks.length === 0 ? (
            <section
              className="surface-card rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-md animate-stagger"
              style={{ '--stagger-index': 4 } as React.CSSProperties}
            >
              <span className="w-12 h-12 rounded-md bg-surface-container-low border border-outline-variant/80 flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                <ClipboardList size={26} className="text-on-surface-variant" aria-hidden="true" />
              </span>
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
                  className="btn-primary inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-lg py-gutter-sm rounded-sm font-label text-label-lg"
                >
                  <Plus size={18} aria-hidden="true" />
                  <span>Add First Task</span>
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLoadSamples()}
                  disabled={seeding}
                  className="btn-secondary inline-flex items-center justify-center min-h-[44px] px-gutter-lg py-gutter-sm rounded-sm text-on-surface disabled:opacity-60 font-label text-label-lg"
                >
                  {seeding ? 'Loading samples...' : 'Load Sample Data'}
                </button>
              </div>
            </section>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
              {/* Recent Tasks */}
              <section
                className="lg:col-span-7 surface-card rounded-md overflow-hidden animate-stagger"
                style={{ '--stagger-index': 4 } as React.CSSProperties}
              >
                <header className="px-gutter-lg py-gutter-md border-b border-outline-variant/80 bg-gradient-to-b from-white to-[#faf9f6] flex items-center justify-between gap-gutter-sm">
                  <h2 className="font-headline text-headline-sm text-on-surface">Recent Tasks</h2>
                  <Link
                    to="/tasks"
                    className="btn-press font-label text-label-md text-primary hover:text-brand-blue-hover whitespace-nowrap"
                  >
                    View all
                  </Link>
                </header>

                <div className="divide-y divide-outline-variant/75">
                  {recentTasks.map((task) => {
                    const overdue = isTaskOverdue(task);
                    const dueSoon = isDeadlineApproaching(task);
                    return (
                      <Link
                        key={task.taskId}
                        to={`/tasks/${task.taskId}`}
                        className="group block px-gutter-lg py-gutter-md hover:bg-surface-container-low/70 active:bg-surface-container-low transition-all duration-150"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-sm">
                          <div className="flex flex-col gap-gutter-xs min-w-0">
                            <span className="font-title text-title-md text-on-surface group-hover:text-primary transition-colors duration-150 truncate">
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
              <section
                className="lg:col-span-5 surface-card rounded-md overflow-hidden animate-stagger"
                style={{ '--stagger-index': 5 } as React.CSSProperties}
              >
                <header className="px-gutter-lg py-gutter-md border-b border-outline-variant/80 bg-gradient-to-b from-white to-[#faf9f6] flex items-center justify-between gap-gutter-sm">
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
                    {volunteerProgress.map((item, idx) => {
                      const pct =
                        item.total > 0 ? Math.round((item.completed / item.total) * 100) : 0;
                      const barColor =
                        pct >= 60
                          ? 'bg-gradient-to-r from-[#00823a] to-[#006d30]'
                          : 'bg-gradient-to-r from-[#046bd2] to-[#0053a6]';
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
                          <div className="w-full h-2.5 rounded-full progress-track overflow-hidden">
                            <div
                              className={`h-full rounded-full progress-fill ${barColor}`}
                              style={{
                                width: `${pct}%`,
                                animationDelay: `${260 + idx * 70}ms`,
                              }}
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
