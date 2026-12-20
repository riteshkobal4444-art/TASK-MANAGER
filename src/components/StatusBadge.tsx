import { Clock } from 'lucide-react';
import type { InviteStatus, TaskStatus } from '../types';
import { getStatusBadgeClasses } from '../utils/validation';

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  return (
    <span
      role="status"
      className={`inline-flex items-center px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm whitespace-nowrap shrink-0 ${getStatusBadgeClasses(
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
      className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-error-container text-on-error-container font-label text-label-sm whitespace-nowrap shrink-0"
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
      className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-label text-label-sm whitespace-nowrap shrink-0"
    >
      <Clock size={13} aria-hidden="true" />
      <span>Due Soon</span>
    </span>
  );
}

export function VolunteerStatusBadge({ status }: { status: InviteStatus }) {
  const classes =
    status === 'Active'
      ? 'bg-success-container text-on-success-container'
      : status === 'Invited'
      ? 'bg-warning-container text-on-warning-container'
      : 'bg-neutral-container text-on-neutral-container';

  return (
    <span
      role="status"
      className={`inline-flex items-center px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm whitespace-nowrap shrink-0 ${classes}`}
    >
      {status}
    </span>
  );
}
