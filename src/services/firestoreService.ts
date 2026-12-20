import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import type {
  ActivityAction,
  Task,
  TaskActivity,
  TaskInput,
  TaskStatus,
  UserProfile,
  VolunteerInvite,
} from '../types';
import { isBootstrappedAdminEmail } from '../types';
import {
  clampText,
  DATE_PATTERN,
  EMAIL_PATTERN,
  emailToInviteId,
  FIELD_LIMITS,
  formatDisplayDate,
  generateInviteToken,
  generateSafeId,
  isInviteExpired,
} from '../utils/validation';

// ---------- User Profile & Provisioning ----------

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchInviteByEmail(email: string): Promise<VolunteerInvite | null> {
  const inviteId = emailToInviteId(email);
  const path = `invites/${inviteId}`;
  try {
    const snap = await getDoc(doc(db, 'invites', inviteId));
    return snap.exists() ? (snap.data() as VolunteerInvite) : null;
  } catch (error) {
    // Expected permission error if not invited or not verified
    if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Ensures an authorized Firebase Auth user has a matching users/{uid} document.
 * - Bootstrapped admin email creates an 'admin' profile.
 * - Invited email with active invite creates a 'volunteer' profile and marks invite Active.
 * - Any other email returns null so the UI displays an Access Restricted notice.
 */
export async function ensureAuthorizedProfile(params: {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
}): Promise<{
  profile: UserProfile | null;
  reason?: 'unverified' | 'not_invited' | 'pending_invite' | 'deactivated';
}> {
  if (!params.emailVerified) {
    return { profile: null, reason: 'unverified' };
  }

  const normalizedEmail = params.email.trim().toLowerCase();
  const existing = await fetchUserProfile(params.uid);

  if (existing) {
    if (!existing.active) {
      return { profile: existing, reason: 'deactivated' };
    }
    return { profile: existing };
  }

  const safeName = clampText(
    params.displayName || normalizedEmail.split('@')[0] || 'Team Member',
    FIELD_LIMITS.NAME_MAX
  );

  // Bootstrapped admin path (verified email allowlist mirrored in firestore.rules)
  if (isBootstrappedAdminEmail(normalizedEmail)) {
    const path = `users/${params.uid}`;
    try {
      await setDoc(doc(db, 'users', params.uid), {
        uid: params.uid,
        name: safeName,
        email: normalizedEmail,
        role: 'admin',
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const created = await fetchUserProfile(params.uid);
      return { profile: created };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  // Invited volunteer must accept through their unique invitation link before accessing the workspace
  const invite = await fetchInviteByEmail(normalizedEmail);
  if (!invite) {
    return { profile: null, reason: 'not_invited' };
  }
  if (!invite.active || invite.status === 'Deactivated') {
    return { profile: null, reason: 'deactivated' };
  }
  if (invite.status === 'Invited') {
    return { profile: null, reason: 'pending_invite' };
  }

  return { profile: null, reason: 'not_invited' };
}

/**
 * Validates a personalized single-use invitation link against Firestore and
 * atomically activates the volunteer account (clearing the token afterward).
 */
export async function acceptVolunteerInvitation(params: {
  inviteId: string;
  token: string;
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
}): Promise<UserProfile> {
  if (!params.emailVerified) {
    throw new Error(
      'Please verify your email address first before activating your invitation.'
    );
  }

  const normalizedEmail = params.email.trim().toLowerCase();
  const expectedInviteId = emailToInviteId(normalizedEmail);
  if (params.inviteId !== expectedInviteId) {
    throw new Error(
      `This invitation link was issued for a different email address than ${normalizedEmail}. Sign in with the exact invited email address.`
    );
  }

  const invite = await fetchInviteByEmail(normalizedEmail);
  if (!invite) {
    throw new Error('This invitation link is invalid or no longer exists.');
  }
  if (!invite.active || invite.status === 'Deactivated') {
    throw new Error(
      'This volunteer invitation has been deactivated by an administrator.'
    );
  }
  if (invite.status === 'Active' || !invite.inviteToken) {
    throw new Error('This invitation link has already been used. Please sign in normally.');
  }
  if (isInviteExpired(invite.expiresAt)) {
    throw new Error(
      'This invitation link has expired. Please ask your Garad Foundation administrator to generate a new invitation link.'
    );
  }
  if (invite.inviteToken !== params.token) {
    throw new Error(
      'This invitation link is invalid or has been replaced by a newer link. Request the latest link from your administrator.'
    );
  }

  const existingUser = await fetchUserProfile(params.uid);
  if (existingUser) {
    if (!existingUser.active) {
      throw new Error('This account has been deactivated by an administrator.');
    }
    return existingUser;
  }

  const safeName = clampText(
    invite.name || params.displayName || normalizedEmail.split('@')[0] || 'Volunteer',
    FIELD_LIMITS.NAME_MAX
  );

  const batchPath = `users/${params.uid}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', params.uid), {
      uid: params.uid,
      name: safeName,
      email: normalizedEmail,
      role: 'volunteer',
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'invites', invite.inviteId), {
      status: 'Active',
      acceptedUid: params.uid,
      inviteToken: '',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    const created = await fetchUserProfile(params.uid);
    if (!created) {
      throw new Error('Account activated, please refresh to continue.');
    }
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, batchPath);
  }
}

export async function updateOwnDisplayName(uid: string, name: string): Promise<void> {
  const safeName = clampText(name, FIELD_LIMITS.NAME_MAX);
  if (!safeName) throw new Error('Display name cannot be empty.');
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      name: safeName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------- Volunteer Directory & Invites (Admin Only) ----------

export function subscribeVolunteers(
  onData: (invites: VolunteerInvite[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'invites'), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as VolunteerInvite);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'invites');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createVolunteerInvite(params: {
  name: string;
  email: string;
  adminUid: string;
}): Promise<VolunteerInvite> {
  const name = clampText(params.name, FIELD_LIMITS.NAME_MAX);
  const email = params.email.trim().toLowerCase();

  if (!name) throw new Error('Please enter the volunteer name.');
  if (!EMAIL_PATTERN.test(email) || email.length > FIELD_LIMITS.EMAIL_MAX) {
    throw new Error('Please enter a valid email address.');
  }

  const inviteId = emailToInviteId(email);
  if (inviteId.length > FIELD_LIMITS.ID_MAX) {
    throw new Error('Email address is too long to create an invitation ID.');
  }

  const path = `invites/${inviteId}`;
  const ref = doc(db, 'invites', inviteId);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      throw new Error('A volunteer with this email address already exists in the directory.');
    }

    const inviteToken = generateInviteToken();
    const expiresAt = Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await setDoc(ref, {
      inviteId,
      name,
      email,
      role: 'volunteer',
      active: true,
      status: 'Invited',
      acceptedUid: '',
      inviteToken,
      expiresAt,
      invitedBy: params.adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const created = await getDoc(ref);
    return created.data() as VolunteerInvite;
  } catch (error) {
    if (error instanceof Error && error.message.includes('already exists')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Generates a fresh single-use invitation token and extends expiration by 7 days,
 * invalidating any previously shared link for this volunteer.
 */
export async function regenerateVolunteerInvite(
  invite: VolunteerInvite
): Promise<VolunteerInvite> {
  if (invite.status === 'Active') {
    throw new Error('This volunteer has already activated their account.');
  }
  const path = `invites/${invite.inviteId}`;
  const inviteToken = generateInviteToken();
  const expiresAt = Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000);

  try {
    await updateDoc(doc(db, 'invites', invite.inviteId), {
      active: true,
      status: 'Invited',
      inviteToken,
      expiresAt,
      updatedAt: serverTimestamp(),
    });
    const updated = await getDoc(doc(db, 'invites', invite.inviteId));
    return updated.data() as VolunteerInvite;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateVolunteerProfile(params: {
  invite: VolunteerInvite;
  name: string;
}): Promise<void> {
  const name = clampText(params.name, FIELD_LIMITS.NAME_MAX);
  if (!name) throw new Error('Volunteer name cannot be empty.');
  const path = `invites/${params.invite.inviteId}`;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'invites', params.invite.inviteId), {
      name,
      updatedAt: serverTimestamp(),
    });
    if (params.invite.acceptedUid) {
      batch.update(doc(db, 'users', params.invite.acceptedUid), {
        name,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setVolunteerActiveState(params: {
  invite: VolunteerInvite;
  active: boolean;
}): Promise<void> {
  const path = `invites/${params.invite.inviteId}`;
  const nextStatus = params.active
    ? params.invite.acceptedUid
      ? 'Active'
      : 'Invited'
    : 'Deactivated';

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'invites', params.invite.inviteId), {
      active: params.active,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    if (params.invite.acceptedUid) {
      batch.update(doc(db, 'users', params.invite.acceptedUid), {
        active: params.active,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Atomically deletes a volunteer's Firestore directory record (/invites/{inviteId})
 * and, if present and still a volunteer role, their profile (/users/{acceptedUid}).
 * Historical tasks, remarks, and activity logs are intentionally preserved.
 * Note: Firebase Authentication user deletion requires a trusted backend/Admin SDK
 * (or manual removal in Firebase Console) and is not executed from the client.
 */
export async function deleteVolunteerAccount(params: {
  invite: VolunteerInvite;
  currentAdminUid: string;
}): Promise<{ profileDeleted: boolean }> {
  const { invite, currentAdminUid } = params;
  if (invite.role !== 'volunteer') {
    throw new Error('Only volunteer accounts can be deleted from Volunteer Management.');
  }
  if (invite.acceptedUid && invite.acceptedUid === currentAdminUid) {
    throw new Error('You cannot delete your own active administrator account.');
  }

  const path = `invites/${invite.inviteId}`;
  try {
    const batch = writeBatch(db);
    let profileDeleted = false;

    if (invite.acceptedUid) {
      const userRef = doc(db, 'users', invite.acceptedUid);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        const userData = userSnap.data() as Partial<UserProfile>;
        if (userData.role === 'admin') {
          throw new Error(
            'This account currently has Administrator privileges and cannot be deleted from Volunteer Management.'
          );
        }
        batch.delete(userRef);
        profileDeleted = true;
      }
    }

    batch.delete(doc(db, 'invites', invite.inviteId));
    await batch.commit();
    return { profileDeleted };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Administrator privileges') ||
        error.message.includes('Only volunteer accounts') ||
        error.message.includes('cannot delete your own'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Tasks ----------

function validateTaskInput(input: TaskInput): TaskInput {
  const title = clampText(input.title, FIELD_LIMITS.TITLE_MAX);
  const description = clampText(input.description, FIELD_LIMITS.DESCRIPTION_MAX);
  const remarks = clampText(input.remarks, FIELD_LIMITS.REMARKS_MAX);
  const assignedTo = input.assignedTo.trim().slice(0, FIELD_LIMITS.ID_MAX);
  const assignedToEmail = input.assignedToEmail.trim().toLowerCase();
  const assignedToName = clampText(input.assignedToName, FIELD_LIMITS.NAME_MAX);

  if (!title) throw new Error('Task title is required.');
  if (!assignedTo || !assignedToEmail || !assignedToName) {
    throw new Error('Please assign this task to a volunteer.');
  }
  if (!EMAIL_PATTERN.test(assignedToEmail)) {
    throw new Error('Assigned volunteer has an invalid email address.');
  }
  if (!DATE_PATTERN.test(input.startDate)) {
    throw new Error('Please select a valid start date.');
  }
  if (!DATE_PATTERN.test(input.deadline)) {
    throw new Error('Please select a valid deadline.');
  }
  if (input.deadline < input.startDate) {
    throw new Error('Deadline cannot be earlier than the start date.');
  }

  return {
    title,
    description,
    assignedTo,
    assignedToEmail,
    assignedToName,
    startDate: input.startDate,
    deadline: input.deadline,
    status: input.status,
    remarks,
  };
}

export function subscribeAllTasks(
  onData: (tasks: Task[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'tasks'), orderBy('updatedAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as Task));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'tasks');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeMyTasks(
  email: string,
  onData: (tasks: Task[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const normalizedEmail = email.trim().toLowerCase();
  const q = query(
    collection(db, 'tasks'),
    where('assignedToEmail', '==', normalizedEmail),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as Task);
      items.sort((a, b) => a.deadline.localeCompare(b.deadline));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'tasks');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function fetchTaskById(taskId: string): Promise<Task | null> {
  const path = `tasks/${taskId}`;
  try {
    const snap = await getDoc(doc(db, 'tasks', taskId));
    return snap.exists() ? (snap.data() as Task) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchTaskCount(): Promise<number> {
  try {
    const snap = await getDocs(query(collection(db, 'tasks'), limit(1)));
    return snap.size;
  } catch {
    return 0;
  }
}

export async function createTask(input: TaskInput, admin: UserProfile): Promise<Task> {
  const clean = validateTaskInput(input);
  const taskId = generateSafeId('task');
  const activityId = generateSafeId('act');
  const path = `tasks/${taskId}`;

  try {
    const batch = writeBatch(db);
    const taskRef = doc(db, 'tasks', taskId);
    const actRef = doc(db, 'tasks', taskId, 'activity', activityId);

    batch.set(taskRef, {
      taskId,
      ...clean,
      createdBy: admin.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(actRef, {
      activityId,
      taskId,
      userId: admin.uid,
      userName: clampText(admin.name, FIELD_LIMITS.NAME_MAX),
      action: 'created',
      details: clampText(
        `Created this task and assigned it to ${clean.assignedToName}.`,
        FIELD_LIMITS.DETAILS_MAX
      ),
      statusAfter: clean.status,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    const created = await fetchTaskById(taskId);
    if (!created) throw new Error('Task could not be loaded after saving.');
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminUpdateTask(
  existing: Task,
  input: TaskInput,
  admin: UserProfile
): Promise<void> {
  const clean = validateTaskInput(input);
  const path = `tasks/${existing.taskId}`;

  const events: { action: ActivityAction; details: string }[] = [];

  if (existing.assignedToEmail !== clean.assignedToEmail) {
    events.push({
      action: 'reassigned',
      details: `Reassigned task from ${existing.assignedToName} to ${clean.assignedToName}.`,
    });
  }
  if (existing.deadline !== clean.deadline) {
    events.push({
      action: 'deadline_changed',
      details: `Changed deadline from ${formatDisplayDate(existing.deadline)} to ${formatDisplayDate(clean.deadline)}.`,
    });
  }
  if (existing.status !== clean.status) {
    events.push({
      action: clean.status === 'Completed' ? 'completed' : 'status_updated',
      details: `Changed status from ${existing.status} to ${clean.status}.`,
    });
  }
  if (clean.remarks && clean.remarks !== existing.remarks) {
    events.push({
      action: 'remark_added',
      details: `Added a remark: "${clean.remarks}"`,
    });
  }
  if (
    events.length === 0 &&
    (existing.title !== clean.title ||
      existing.description !== clean.description ||
      existing.startDate !== clean.startDate)
  ) {
    events.push({
      action: 'updated',
      details: 'Updated task title, description, or schedule.',
    });
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'tasks', existing.taskId), {
      ...clean,
      updatedAt: serverTimestamp(),
    });

    for (const evt of events) {
      const activityId = generateSafeId('act');
      const actRef = doc(db, 'tasks', existing.taskId, 'activity', activityId);
      batch.set(actRef, {
        activityId,
        taskId: existing.taskId,
        userId: admin.uid,
        userName: clampText(admin.name, FIELD_LIMITS.NAME_MAX),
        action: evt.action,
        details: clampText(evt.details, FIELD_LIMITS.DETAILS_MAX),
        statusAfter: clean.status,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTaskProgress(params: {
  task: Task;
  status: TaskStatus;
  remark: string;
  actor: UserProfile;
}): Promise<void> {
  const { task, status, actor } = params;
  const trimmedRemark = clampText(params.remark, FIELD_LIMITS.REMARKS_MAX);
  const path = `tasks/${task.taskId}`;

  const statusChanged = status !== task.status;
  const hasNewRemark = trimmedRemark.length > 0 && trimmedRemark !== task.remarks;
  const nextRemarks = trimmedRemark.length > 0 ? trimmedRemark : task.remarks;

  if (!statusChanged && !hasNewRemark) {
    return;
  }

  let action: ActivityAction = 'status_updated';
  let details = '';

  if (status === 'Completed' && statusChanged) {
    action = 'completed';
    details = hasNewRemark
      ? `Marked task as Completed with remark: "${trimmedRemark}"`
      : `Changed status from ${task.status} to Completed.`;
  } else if (statusChanged && hasNewRemark) {
    action = 'status_updated';
    details = `Changed status from ${task.status} to ${status}. Remark: "${trimmedRemark}"`;
  } else if (hasNewRemark) {
    action = 'remark_added';
    details = `Added a remark: "${trimmedRemark}"`;
  } else {
    action = 'status_updated';
    details = `Changed status from ${task.status} to ${status}.`;
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'tasks', task.taskId), {
      status,
      remarks: nextRemarks,
      updatedAt: serverTimestamp(),
    });

    const activityId = generateSafeId('act');
    batch.set(doc(db, 'tasks', task.taskId, 'activity', activityId), {
      activityId,
      taskId: task.taskId,
      userId: actor.uid,
      userName: clampText(actor.name, FIELD_LIMITS.NAME_MAX),
      action,
      details: clampText(details, FIELD_LIMITS.DETAILS_MAX),
      statusAfter: status,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTask(taskId: string): Promise<void> {
  const path = `tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Task Activity ----------

export function subscribeTaskActivity(
  taskId: string,
  onData: (items: TaskActivity[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const path = `tasks/${taskId}/activity`;
  const q = query(
    collection(db, 'tasks', taskId, 'activity'),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as TaskActivity));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
