import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { PageLoading } from '../components/LoadingSkeleton';
import { useAuth } from '../context/AuthContext';
import { formatReadableError } from '../firebase/config';
import { AppLayout } from '../layouts/AppLayout';
import {
  adminUpdateTask,
  createTask,
  fetchTaskById,
  subscribeVolunteers,
} from '../services/firestoreService';
import type { Task, TaskStatus, VolunteerInvite } from '../types';
import { TASK_STATUS_OPTIONS } from '../types';
import { FIELD_LIMITS, getTodayIso } from '../utils/validation';

interface AssigneeOption {
  id: string;
  email: string;
  name: string;
  label: string;
}

export function AddEditTaskPage() {
  const { taskId } = useParams<{ taskId?: string }>();
  const isEditing = Boolean(taskId);
  const navigate = useNavigate();
  const { profile, authReady } = useAuth();

  const [existingTask, setExistingTask] = useState<Task | null>(null);
  const [volunteers, setVolunteers] = useState<VolunteerInvite[]>([]);
  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assigneeEmail, setAssigneeEmail] = useState('');
  const [startDate, setStartDate] = useState(getTodayIso());
  const [deadline, setDeadline] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  });
  const [status, setStatus] = useState<TaskStatus>('Not Started');
  const [remarks, setRemarks] = useState('');

  useEffect(() => {
    if (!authReady || !profile) return;
    const unsub = subscribeVolunteers(
      (list) => setVolunteers(list),
      (err) => setErrorMsg(formatReadableError(err))
    );
    return () => unsub();
  }, [authReady, profile]);

  useEffect(() => {
    if (!isEditing || !taskId || !authReady) return;
    let active = true;
    setLoading(true);
    fetchTaskById(taskId)
      .then((found) => {
        if (!active) return;
        if (!found) {
          setErrorMsg('Task not found.');
          setLoading(false);
          return;
        }
        setExistingTask(found);
        setTitle(found.title);
        setDescription(found.description);
        setAssigneeEmail(found.assignedToEmail.toLowerCase());
        setStartDate(found.startDate);
        setDeadline(found.deadline);
        setStatus(found.status);
        setRemarks(found.remarks);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(formatReadableError(err));
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isEditing, taskId, authReady]);

  const assigneeOptions = useMemo<AssigneeOption[]>(() => {
    const map = new Map<string, AssigneeOption>();

    for (const v of volunteers) {
      if (!v.active && existingTask?.assignedToEmail.toLowerCase() !== v.email.toLowerCase()) {
        continue;
      }
      const email = v.email.toLowerCase();
      map.set(email, {
        id: v.acceptedUid || v.inviteId,
        email,
        name: v.name,
        label: v.status === 'Invited' ? `${v.name} (Invited)` : v.status === 'Deactivated' ? `${v.name} (Deactivated)` : v.name,
      });
    }

    if (profile) {
      const adminEmail = profile.email.toLowerCase();
      if (!map.has(adminEmail)) {
        map.set(adminEmail, {
          id: profile.uid,
          email: adminEmail,
          name: profile.name,
          label: `${profile.name} (Admin)`,
        });
      }
    }

    if (existingTask) {
      const email = existingTask.assignedToEmail.toLowerCase();
      if (!map.has(email)) {
        map.set(email, {
          id: existingTask.assignedTo,
          email,
          name: existingTask.assignedToName,
          label: existingTask.assignedToName,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [volunteers, profile, existingTask]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setErrorMsg(null);

    if (!title.trim()) {
      setErrorMsg('Task title is required.');
      return;
    }

    const chosen = assigneeOptions.find((opt) => opt.email === assigneeEmail.toLowerCase());
    if (!chosen) {
      setErrorMsg('Please select a volunteer to assign this task to.');
      return;
    }

    if (deadline < startDate) {
      setErrorMsg('Deadline cannot be earlier than the start date.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        assignedTo: chosen.id,
        assignedToEmail: chosen.email,
        assignedToName: chosen.name,
        startDate,
        deadline,
        status,
        remarks: remarks.trim(),
      };

      if (isEditing && existingTask) {
        await adminUpdateTask(existingTask, payload, profile);
        navigate(`/tasks/${existingTask.taskId}`, { replace: true });
      } else {
        const created = await createTask(payload, profile);
        navigate(`/tasks/${created.taskId}`, { replace: true });
      }
    } catch (error) {
      setErrorMsg(formatReadableError(error));
    } finally {
      setSaving(false);
    }
  };

  const backDestination = isEditing && taskId ? `/tasks/${taskId}` : '/tasks';
  const backLabel = isEditing ? 'Back to Task Details' : 'Back to All Tasks';

  return (
    <AppLayout
      maxWidthClass="max-w-2xl"
      mobileBackTo={{ to: backDestination, label: isEditing ? 'Task Details' : 'All Tasks' }}
    >
      {loading ? (
        <PageLoading label="Loading task form..." />
      ) : (
        <div className="flex flex-col gap-gutter-lg">
          {/* Back & Title */}
          <div className="flex flex-col gap-gutter-sm">
            <Link
              to={backDestination}
              className="hidden lg:inline-flex items-center gap-gutter-xs text-on-surface-variant hover:text-primary self-start"
            >
              <ArrowLeft size={18} aria-hidden="true" />
              <span className="font-label text-label-md">{backLabel}</span>
            </Link>
            <h1 className="font-headline text-headline-md lg:text-headline-lg text-on-surface">
              {isEditing ? 'Edit Task' : 'Add New Task'}
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              {isEditing
                ? 'Update task details, reassignment, schedule, or status.'
                : 'Create a new task and assign it to a Garad Foundation team member.'}
            </p>
          </div>

          {errorMsg && (
            <FeedbackBanner
              variant="error"
              message={errorMsg}
              onDismiss={() => setErrorMsg(null)}
            />
          )}

          {/* Form Card */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg lg:p-gutter-xl">
            <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-gutter-md">
              {/* Task Title */}
              <label className="flex flex-col gap-gutter-xs w-full">
                <span className="font-label text-label-md text-on-surface">Task title</span>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.TITLE_MAX}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Concept Note Development"
                  className="w-full min-h-[44px] px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-brand-blue focus:ring-2 focus:ring-primary-container focus:outline-none transition-colors duration-state-change"
                />
              </label>

              {/* Short Description */}
              <label className="flex flex-col gap-gutter-xs w-full">
                <span className="font-label text-label-md text-on-surface">
                  Short description
                </span>
                <textarea
                  rows={3}
                  maxLength={FIELD_LIMITS.DESCRIPTION_MAX}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Outline the key deliverable and any helpful context for the volunteer..."
                  className="w-full px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-brand-blue focus:ring-2 focus:ring-primary-container focus:outline-none transition-colors duration-state-change"
                />
              </label>

              {/* Assign Volunteer */}
              <label className="flex flex-col gap-gutter-xs w-full">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-md text-on-surface">
                    Assign volunteer
                  </span>
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Admin only
                  </span>
                </div>
                <select
                  required
                  value={assigneeEmail}
                  onChange={(e) => setAssigneeEmail(e.target.value)}
                  className="w-full min-h-[44px] px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-body-md text-on-surface focus:border-brand-blue focus:ring-2 focus:ring-primary-container focus:outline-none transition-colors duration-state-change"
                >
                  <option value="">Select a volunteer</option>
                  {assigneeOptions.map((opt) => (
                    <option key={opt.email} value={opt.email}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {volunteers.length === 0 && (
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Need to add a volunteer first?{' '}
                    <Link to="/volunteers" className="text-primary hover:underline">
                      Open Volunteers directory
                    </Link>
                    .
                  </p>
                )}
              </label>

              {/* Start Date & Deadline */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs w-full">
                  <span className="font-label text-label-md text-on-surface">Start date</span>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full min-h-[44px] px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface focus:border-brand-blue focus:ring-2 focus:ring-primary-container focus:outline-none transition-colors duration-state-change"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs w-full">
                  <span className="font-label text-label-md text-on-surface">Deadline</span>
                  <input
                    type="date"
                    required
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full min-h-[44px] px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface focus:border-brand-blue focus:ring-2 focus:ring-primary-container focus:outline-none transition-colors duration-state-change"
                  />
                </label>
              </div>

              {/* Status */}
              <label className="flex flex-col gap-gutter-xs w-full">
                <span className="font-label text-label-md text-on-surface">Status</span>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TaskStatus)}
                  className="w-full min-h-[44px] px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-body-md text-on-surface focus:border-brand-blue focus:ring-2 focus:ring-primary-container focus:outline-none transition-colors duration-state-change"
                >
                  {TASK_STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>

              {/* Initial / Latest Remark (optional) */}
              <label className="flex flex-col gap-gutter-xs w-full">
                <span className="font-label text-label-md text-on-surface">
                  Remark (optional)
                </span>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.REMARKS_MAX}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Optional note or instruction..."
                  className="w-full min-h-[44px] px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-brand-blue focus:ring-2 focus:ring-primary-container focus:outline-none transition-colors duration-state-change"
                />
              </label>

              {/* Actions */}
              <div className="pt-gutter-md border-t border-outline-variant flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-gutter-sm">
                <Link
                  to={backDestination}
                  className="inline-flex items-center justify-center min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-lg transition-colors duration-state-change"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary hover:bg-brand-blue-hover disabled:opacity-60 font-label text-label-lg transition-colors duration-state-change"
                >
                  {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Save Task'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </AppLayout>
  );
}
