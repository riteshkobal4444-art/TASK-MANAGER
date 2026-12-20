import type { Timestamp } from 'firebase/firestore';
import type { Task, TaskStatus } from '../types';

// Bounds synchronized verbatim with firebase-blueprint.json
export const FIELD_LIMITS = {
  ID_MAX: 128,
  NAME_MIN: 1,
  NAME_MAX: 120,
  EMAIL_MIN: 3,
  EMAIL_MAX: 160,
  TITLE_MIN: 1,
  TITLE_MAX: 160,
  DESCRIPTION_MAX: 2000,
  REMARKS_MAX: 1000,
  DETAILS_MAX: 1000,
  DATE_LENGTH: 10,
} as const;

export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

/**
 * Deterministic ID derived from lowercase email.
 * Mirrors emailToKey() in firestore.rules exactly.
 */
export function emailToInviteId(email: string): string {
  const normalized = email.trim().toLowerCase();
  const key = normalized
    .replace(/_/g, '_US_')
    .replace(/@/g, '_AT_')
    .replace(/\./g, '_DOT_')
    .replace(/-/g, '_DASH_')
    .replace(/\+/g, '_PLUS_');
  return `inv_${key}`;
}

export function generateSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `${prefix}_${rand}`.slice(0, FIELD_LIMITS.ID_MAX);
}

/**
 * Generates a cryptographically strong 32-char hex token for single-use invite links.
 */
export function generateInviteToken(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const INVITE_SUBJECT =
  "You're Invited to Join Garad Foundation's Task Management Team";

export function buildInviteUrl(inviteId: string, token: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : '';
  const params = new URLSearchParams({ id: inviteId, token });
  return `${origin}/invite?${params.toString()}`;
}

export function buildInviteEmailBody(volunteerName: string, inviteUrl: string): string {
  return `Dear ${volunteerName},

Greetings from Garad Foundation!

You have been invited to join the Garad Foundation Task Management Platform.

This platform will help you access your assigned tasks, track deadlines, share progress updates and stay connected with the team.

To get started, please accept your invitation and set up your account using the link below.

Accept Invitation & Join Now:
${inviteUrl}

We look forward to having you on board and working together towards our mission.

Warm regards,
Team Garad Foundation

This invitation is intended only for the recipient. If you were not expecting it, you can safely ignore this email.`;
}

export function buildGmailComposeUrl(
  email: string,
  volunteerName: string,
  inviteUrl: string
): string {
  const params = new URLSearchParams({
    view: 'cm',
    fs: '1',
    to: email,
    su: INVITE_SUBJECT,
    body: buildInviteEmailBody(volunteerName, inviteUrl),
  });
  return `https://mail.google.com/mail/?${params.toString()}`;
}

export function buildWhatsAppShareUrl(volunteerName: string, inviteUrl: string): string {
  const text = buildInviteEmailBody(volunteerName, inviteUrl);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function isInviteExpired(expiresAt?: Timestamp | null): boolean {
  if (!expiresAt) return false;
  try {
    return expiresAt.toMillis() < Date.now();
  } catch {
    return false;
  }
}

export function getTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isTaskOverdue(task: Pick<Task, 'deadline' | 'status'>): boolean {
  if (task.status === 'Completed' || task.status === 'On Hold') {
    return false;
  }
  if (!task.deadline || !DATE_PATTERN.test(task.deadline)) {
    return false;
  }
  return task.deadline < getTodayIso();
}

export function isDeadlineApproaching(
  task: Pick<Task, 'deadline' | 'status'>,
  withinDays = 3
): boolean {
  if (task.status === 'Completed' || task.status === 'On Hold') {
    return false;
  }
  if (!task.deadline || !DATE_PATTERN.test(task.deadline)) {
    return false;
  }
  const today = getTodayIso();
  if (task.deadline < today) {
    return false;
  }
  const nowMs = new Date(`${today}T00:00:00`).getTime();
  const dueMs = new Date(`${task.deadline}T00:00:00`).getTime();
  const diffDays = Math.ceil((dueMs - nowMs) / (1000 * 60 * 60 * 24));
  return diffDays >= 0 && diffDays <= withinDays;
}

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate || !DATE_PATTERN.test(isoDate)) return isoDate || '—';
  const [y, m, d] = isoDate.split('-');
  const monthIndex = Number(m) - 1;
  const month = SHORT_MONTHS[monthIndex] ?? m;
  return `${d} ${month} ${y}`;
}

export function formatTimestamp(ts?: Timestamp | null): string {
  if (!ts) return 'Just now';
  try {
    const date = ts.toDate();
    const day = String(date.getDate()).padStart(2, '0');
    const month = SHORT_MONTHS[date.getMonth()] ?? '';
    const year = date.getFullYear();
    const time = date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    return `${day} ${month} ${year}, ${time}`;
  } catch {
    return '—';
  }
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'GF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function clampText(val: string, max: number): string {
  return val.trim().slice(0, max);
}

export function getStatusBadgeClasses(status: TaskStatus): string {
  switch (status) {
    case 'Completed':
      return 'bg-success-container text-on-success-container';
    case 'In Progress':
      return 'bg-primary-container text-on-primary-container';
    case 'Pending':
      return 'bg-warning-container text-on-warning-container';
    case 'On Hold':
      return 'bg-surface-container text-on-surface-variant';
    case 'Not Started':
    default:
      return 'bg-neutral-container text-on-neutral-container';
  }
}
