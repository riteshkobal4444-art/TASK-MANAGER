import { Clock } from 'lucide-react';
import type { InviteStatus, TaskStatus } from '../types';
import { getStatusBadgeClasses } from '../utils/validation';

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  return (
    <span
      role="status"
      className={`badge-status inline-flex items-center px-gutter-sm py-gutter-xs rounded-full border border-black/[0.04] font-label text-label-sm whitespace-nowrap shrink-0 ${getStatusBadgeClasses(
        status
      )}`}
    >
      {status}
    </span>
  );
}

export function OverdueBadge() {
  return (
    <span
      role="status"
      className="badge-status inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full border border-error/15 bg-error-container text-on-error-container font-label text-label-sm whitespace-nowrap shrink-0"
    >
      <Clock size={13} aria-hidden="true" />
      <span>Overdue</span>
    </span>
  );
}

export function DueSoonBadge() {
  return (
    <span
      role="status"
      className="badge-status inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full border border-warning/15 bg-warning-container text-on-warning-container font-label text-label-sm whitespace-nowrap shrink-0"
    >
      <Clock size={13} aria-hidden="true" />
      <span>Due Soon</span>
    </span>
  );
}

export function VolunteerStatusBadge({ status }: { status: InviteStatus }) {
  const classes =
    status === 'Active'
      ? 'bg-success-container text-on-success-container border-success/15'
      : status === 'Invited'
      ? 'bg-warning-container text-on-warning-container border-warning/15'
      : 'bg-neutral-container text-on-neutral-container border-black/[0.05]';

  return (
    <span
      role="status"
      className={`badge-status inline-flex items-center px-gutter-sm py-gutter-xs rounded-full border font-label text-label-sm whitespace-nowrap shrink-0 ${classes}`}
    >
      {status}
    </span>
  );
}
