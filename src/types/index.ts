import { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'volunteer';

export type TaskStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Pending'
  | 'Completed'
  | 'On Hold';

export type InviteStatus = 'Invited' | 'Active' | 'Deactivated';

export type ActivityAction =
  | 'created'
  | 'assigned'
  | 'reassigned'
  | 'deadline_changed'
  | 'status_updated'
  | 'remark_added'
  | 'completed'
  | 'updated';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface VolunteerInvite {
  inviteId: string;
  name: string;
  email: string;
  role: 'volunteer';
  active: boolean;
  status: InviteStatus;
  acceptedUid: string;
  inviteToken?: string;
  expiresAt?: Timestamp;
  invitedBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Task {
  taskId: string;
  title: string;
  description: string;
  assignedTo: string;
  assignedToEmail: string;
  assignedToName: string;
  createdBy: string;
  startDate: string; // YYYY-MM-DD
  deadline: string; // YYYY-MM-DD
  status: TaskStatus;
  remarks: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TaskActivity {
  activityId: string;
  taskId: string;
  userId: string;
  userName: string;
  action: ActivityAction;
  details: string;
  statusAfter: TaskStatus;
  createdAt: Timestamp;
}

export interface TaskInput {
  title: string;
  description: string;
  assignedTo: string;
  assignedToEmail: string;
  assignedToName: string;
  startDate: string;
  deadline: string;
  status: TaskStatus;
  remarks: string;
}

export const TASK_STATUS_OPTIONS: TaskStatus[] = [
  'Not Started',
  'In Progress',
  'Pending',
  'Completed',
  'On Hold',
];

export const BOOTSTRAPPED_ADMIN_EMAIL = 'riteshkobal4444@gmail.com';

export const BOOTSTRAPPED_ADMIN_EMAILS: readonly string[] = [
  'riteshkobal4444@gmail.com',
  'garadfoundation@gmail.com',
];

export function isBootstrappedAdminEmail(email: string): boolean {
  return BOOTSTRAPPED_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}
