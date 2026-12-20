import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { PageLoading } from '../components/LoadingSkeleton';
import { DueSoonBadge, OverdueBadge, TaskStatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { formatReadableError } from '../firebase/config';
import { AppLayout } from '../layouts/AppLayout';
import {
  deleteTask,
  fetchTaskById,
  subscribeTaskActivity,
  updateTaskProgress,
} from '../services/firestoreService';
import type { Task, TaskActivity, TaskStatus } from '../types';
import { TASK_STATUS_OPTIONS } from '../types';
import {
  FIELD_LIMITS,
  formatDisplayDate,
  formatTimestamp,
  isDeadlineApproaching,
  isTaskOverdue,
} from '../utils/validation';

export function TaskDetailsPage() {
  const { taskId } = useParams<{ taskId: string }>();
  const navigate = useNavigate();
  const { profile, isAdmin, authReady } = useAuth();

  const [task, setTask] = useState<Task | null>(null);
  const [activity, setActivity] = useState<TaskActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [status, setStatus] = useState<TaskStatus>('Not Started');
  const [remark, setRemark] = useState('');
  const [saving, setSaving] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!taskId || !authReady || !profile) return;
    let active = true;

    setLoading(true);
    fetchTaskById(taskId)
      .then((found) => {
        if (!active) return;
        if (!found) {
          setErrorMsg('Task not found or you do not have permission to view it.');
          setLoading(false);
          return;
        }
        setTask(found);
        setStatus(found.status);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(formatReadableError(err));
        setLoading(false);
      });

    const unsubActivity = subscribeTaskActivity(
      taskId,
      (items) => {
        if (active) setActivity(items);
      },
      (err) => {
        if (active) setErrorMsg(formatReadableError(err));
      }
    );

    return () => {
      active = false;
      unsubActivity();
    };
  }, [taskId, authReady, profile]);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || !profile) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (status === task.status && !remark.trim()) {
      setErrorMsg('Change the status or add a remark before saving.');
      return;
    }

    setSaving(true);
    try {
      await updateTaskProgress({
        task,
        status,
        remark,
        actor: profile,
      });
      const refreshed = await fetchTaskById(task.taskId);
      if (refreshed) {
        setTask(refreshed);
        setStatus(refreshed.status);
      }
      setRemark('');
      setSuccessMsg(
        status === 'Completed' && task.status !== 'Completed'
          ? 'Task marked as completed and logged in activity history.'
          : 'Task updated and logged in activity history.'
      );
    } catch (error) {
      setErrorMsg(formatReadableError(error));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!task) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteTask(task.taskId);
      navigate('/tasks', { replace: true });
    } catch (error) {
      setErrorMsg(formatReadableError(error));
      setDeleting(false);
    }
  };

  const backTo = isAdmin ? '/tasks' : '/my-tasks';
  const backLabel = isAdmin ? 'All Tasks' : 'My Tasks';
  const overdue = task ? isTaskOverdue(task) : false;
  const dueSoon = task ? isDeadlineApproaching(task) : false;
  const isLockedForVolunteer = Boolean(task && !isAdmin && task.status === 'Completed');

  return (
    <AppLayout
      maxWidthClass="max-w-4xl"
      mobileBackTo={{ to: backTo, label: backLabel }}
      mobileHeaderAction={
        isAdmin && task ? (
          <Link
            to={`/tasks/${task.taskId}/edit`}
            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-md whitespace-nowrap shrink-0"
          >
            <Pencil size={16} aria-hidden="true" />
            <span>Edit</span>
          </Link>
        ) : undefined
      }
    >
      {loading ? (
        <PageLoading label="Loading task details..." />
      ) : !task ? (
        <div className="flex flex-col gap-gutter-md">
          <Link
            to={backTo}
            className="inline-flex items-center gap-gutter-xs text-on-surface-variant hover:text-primary self-start"
          >
            <ArrowLeft size={18} aria-hidden="true" />
            <span className="font-label text-label-md">Back to {backLabel}</span>
          </Link>
          <FeedbackBanner
            variant="error"
            message={errorMsg || 'Task could not be found.'}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-gutter-lg">
          {/* Back Link & Header Actions */}
          <div className="flex flex-col gap-gutter-sm">
            <Link
              to={backTo}
              className="hidden lg:inline-flex items-center gap-gutter-xs text-on-surface-variant hover:text-primary self-start"
            >
              <ArrowLeft size={18} aria-hidden="true" />
              <span className="font-label text-label-md">Back to {backLabel}</span>
            </Link>

            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex flex-wrap items-center gap-gutter-xs">
                  {overdue && <OverdueBadge />}
                  {!overdue && dueSoon && <DueSoonBadge />}
                  <TaskStatusBadge status={task.status} />
                </div>
                <h1 className="font-headline text-headline-md lg:text-headline-lg text-on-surface">
                  {task.title}
                </h1>
              </div>

              {isAdmin && (
                <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
                  <Link
                    to={`/tasks/${task.taskId}/edit`}
                    className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-md py-gutter-sm rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-lg whitespace-nowrap transition-colors duration-state-change"
                  >
                    <Pencil size={17} aria-hidden="true" />
                    <span>Edit Task</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-md py-gutter-sm rounded bg-error-container text-on-error-container border border-outline-variant hover:bg-error hover:text-on-error font-label text-label-lg whitespace-nowrap transition-colors duration-state-change"
                  >
                    <Trash2 size={17} aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Delete Confirmation Banner */}
          {confirmDelete && isAdmin && (
            <div
              role="alert"
              className="bg-error-container border border-outline-variant rounded-md p-gutter-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-sm"
            >
              <p className="font-body text-body-md text-on-error-container">
                Delete this task permanently? This cannot be undone.
              </p>
              <div className="flex items-center gap-gutter-sm shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  disabled={deleting}
                  className="min-h-[40px] px-gutter-md py-gutter-xs rounded bg-surface-container-lowest text-on-surface border border-outline-variant font-label text-label-md"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  disabled={deleting}
                  className="inline-flex items-center min-h-[40px] px-gutter-md py-gutter-xs rounded bg-error text-on-error font-label text-label-md disabled:opacity-60"
                >
                  {deleting ? 'Deleting...' : 'Confirm Delete'}
                </button>
              </div>
            </div>
          )}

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

          {/* Task Summary & Metadata Card */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-label text-label-md text-on-surface-variant">Description</h2>
              <p className="font-body text-body-lg text-on-surface max-w-prose">
                {task.description || 'No description provided for this task.'}
              </p>
            </div>

            {task.remarks && (
              <div className="flex flex-col gap-gutter-xs pt-gutter-md border-t border-outline-variant">
                <h2 className="font-label text-label-md text-on-surface-variant">
                  Latest Remark
                </h2>
                <p className="font-body text-body-md text-on-surface max-w-prose">
                  {task.remarks}
                </p>
              </div>
            )}

            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md pt-gutter-md border-t border-outline-variant">
              <div className="flex flex-col gap-gutter-xs">
                <dt className="font-label text-label-md text-on-surface-variant">
                  Assigned Volunteer
                </dt>
                <dd className="font-title text-title-md text-on-surface">
                  {task.assignedToName}
                </dd>
                {isAdmin && (
                  <dd className="font-body text-body-sm text-on-surface-variant truncate">
                    {task.assignedToEmail}
                  </dd>
                )}
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <dt className="font-label text-label-md text-on-surface-variant">Created</dt>
                <dd className="font-mono text-mono-sm text-on-surface tabular-nums">
                  {formatTimestamp(task.createdAt)}
                </dd>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <dt className="font-label text-label-md text-on-surface-variant">Start Date</dt>
                <dd className="font-mono text-mono-sm text-on-surface tabular-nums">
                  {formatDisplayDate(task.startDate)}
                </dd>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <dt className="font-label text-label-md text-on-surface-variant">Deadline</dt>
                <dd
                  className={`font-mono text-mono-sm tabular-nums ${
                    overdue ? 'text-error' : 'text-on-surface'
                  }`}
                >
                  {formatDisplayDate(task.deadline)}
                </dd>
              </div>
            </dl>
          </section>

          {/* Update Progress & Remarks */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-headline text-headline-sm text-on-surface">
                Update Progress &amp; Remarks
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                {isLockedForVolunteer
                  ? 'This task is marked completed. Contact an administrator if it needs to be reopened.'
                  : 'Volunteers can update only their own assigned tasks; admins can update any task.'}
              </p>
            </div>

            {!isLockedForVolunteer && (
              <form onSubmit={(e) => void handleUpdate(e)} className="flex flex-col gap-gutter-md">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-md">
                  <label className="sm:col-span-4 flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-on-surface">Status</span>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as TaskStatus)}
                      className="w-full min-h-[44px] px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-body-md text-on-surface focus:border-brand-blue focus:ring-2 focus:ring-primary-container focus:outline-none"
                    >
                      {TASK_STATUS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="sm:col-span-8 flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-on-surface">Add remark</span>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.REMARKS_MAX}
                      value={remark}
                      onChange={(e) => setRemark(e.target.value)}
                      placeholder="Share an update or blocker..."
                      className="w-full min-h-[44px] px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-brand-blue focus:ring-2 focus:ring-primary-container focus:outline-none"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center justify-center min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary hover:bg-brand-blue-hover disabled:opacity-60 font-label text-label-lg transition-colors duration-state-change"
                  >
                    {saving ? 'Saving...' : 'Save Update'}
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Activity History */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden">
            <header className="px-gutter-lg py-gutter-md border-b border-outline-variant">
              <h2 className="font-headline text-headline-sm text-on-surface">
                Activity History
              </h2>
            </header>

            {activity.length === 0 ? (
              <div className="px-gutter-lg py-gutter-lg text-center">
                <p className="font-body text-body-sm text-on-surface-variant">
                  No activity recorded yet.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-outline-variant">
                {activity.map((entry) => (
                  <li
                    key={entry.activityId}
                    className="px-gutter-lg py-gutter-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-xs"
                  >
                    <div className="flex flex-col gap-gutter-xs">
                      <p className="font-body text-body-md text-on-surface">
                        <strong className="font-semibold">{entry.userName}</strong>{' '}
                        {entry.details}
                      </p>
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Status: {entry.statusAfter}
                      </span>
                    </div>
                    <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums shrink-0">
                      {formatTimestamp(entry.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </AppLayout>
  );
}
