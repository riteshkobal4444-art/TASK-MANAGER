import { doc, getDoc, serverTimestamp, Timestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import type { TaskStatus, UserProfile } from '../types';
import { emailToInviteId, generateInviteToken } from '../utils/validation';

interface SeedVolunteer {
  name: string;
  email: string;
}

interface SeedTask {
  id: string;
  title: string;
  description: string;
  volunteerEmail: string;
  volunteerName: string;
  startOffsetDays: number;
  deadlineOffsetDays: number;
  status: TaskStatus;
  remarks: string;
}

const SAMPLE_VOLUNTEERS: SeedVolunteer[] = [
  { name: 'Aarav Kulkarni', email: 'aarav.k@garadfoundation.org' },
  { name: 'Sneha Patil', email: 'sneha.p@garadfoundation.org' },
  { name: 'Rohan Deshmukh', email: 'rohan.d@garadfoundation.org' },
  { name: 'Priya Nair', email: 'priya.n@garadfoundation.org' },
];

const SAMPLE_TASKS: SeedTask[] = [
  {
    id: 'sample_website_dev',
    title: 'Website Development & Completion',
    description:
      'Finalise the Mission Bharari and Project Urja programme pages, update volunteer registration links, and verify mobile responsiveness before publishing.',
    volunteerEmail: 'rohan.d@garadfoundation.org',
    volunteerName: 'Rohan Deshmukh',
    startOffsetDays: -15,
    deadlineOffsetDays: -2,
    status: 'In Progress',
    remarks: 'Updated volunteer form link and mobile header spacing.',
  },
  {
    id: 'sample_activity_report',
    title: 'Activity Report Preparation & Generation',
    description:
      'Compile monthly field activities, attendance summaries, and photograph captions for trustee review.',
    volunteerEmail: 'sneha.p@garadfoundation.org',
    volunteerName: 'Sneha Patil',
    startOffsetDays: -6,
    deadlineOffsetDays: 2,
    status: 'Pending',
    remarks: 'Waiting on workshop sign-in sheets from two community centres.',
  },
  {
    id: 'sample_annual_report',
    title: 'Annual Report Preparation',
    description:
      'Compile annual programme impact figures and Palghar education kit distribution metrics.',
    volunteerEmail: 'aarav.k@garadfoundation.org',
    volunteerName: 'Aarav Kulkarni',
    startOffsetDays: -8,
    deadlineOffsetDays: 8,
    status: 'In Progress',
    remarks: 'Drafted education section; waiting for finance totals.',
  },
  {
    id: 'sample_concept_note',
    title: 'Concept Note Development',
    description:
      'Draft a concise 3-page concept note for the upcoming rural youth digital literacy initiative.',
    volunteerEmail: 'priya.n@garadfoundation.org',
    volunteerName: 'Priya Nair',
    startOffsetDays: 0,
    deadlineOffsetDays: 10,
    status: 'Not Started',
    remarks: '',
  },
  {
    id: 'sample_csr_research',
    title: 'CSR & Funding Opportunities Research',
    description:
      'Shortlist 10 Thane & Navi Mumbai CSR partners aligned with youth education initiatives.',
    volunteerEmail: 'aarav.k@garadfoundation.org',
    volunteerName: 'Aarav Kulkarni',
    startOffsetDays: -14,
    deadlineOffsetDays: -5,
    status: 'On Hold',
    remarks: 'Paused pending updated 80G certificate copy.',
  },
  {
    id: 'sample_statutory_compliance',
    title: 'Statutory Compliance & Regulatory Requirements Completion',
    description:
      'Complete annual charity filing checklist, verify signed audit statements, and archive acknowledgement receipts.',
    volunteerEmail: 'sneha.p@garadfoundation.org',
    volunteerName: 'Sneha Patil',
    startOffsetDays: -20,
    deadlineOffsetDays: -8,
    status: 'Completed',
    remarks: 'All compliance filings submitted and archived.',
  },
];

function dateWithOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Seeds development-only sample volunteers and the 6 Garad Foundation tasks
 * on explicit admin action. Never runs automatically on mount.
 */
export async function loadSampleFoundationData(admin: UserProfile): Promise<void> {
  const batch = writeBatch(db);
  const expiresAt = Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000);

  try {
    for (const vol of SAMPLE_VOLUNTEERS) {
      const inviteId = emailToInviteId(vol.email);
      const ref = doc(db, 'invites', inviteId);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        batch.set(ref, {
          inviteId,
          name: vol.name,
          email: vol.email,
          role: 'volunteer',
          active: true,
          status: 'Invited',
          acceptedUid: '',
          inviteToken: generateInviteToken(),
          expiresAt,
          invitedBy: admin.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    for (const task of SAMPLE_TASKS) {
      const taskRef = doc(db, 'tasks', task.id);
      const snap = await getDoc(taskRef);
      if (!snap.exists()) {
        const inviteId = emailToInviteId(task.volunteerEmail);
        batch.set(taskRef, {
          taskId: task.id,
          title: task.title,
          description: task.description,
          assignedTo: inviteId,
          assignedToEmail: task.volunteerEmail,
          assignedToName: task.volunteerName,
          createdBy: admin.uid,
          startDate: dateWithOffset(task.startOffsetDays),
          deadline: dateWithOffset(task.deadlineOffsetDays),
          status: task.status,
          remarks: task.remarks,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const actId = `act_${task.id}_init`;
        batch.set(doc(db, 'tasks', task.id, 'activity', actId), {
          activityId: actId,
          taskId: task.id,
          userId: admin.uid,
          userName: admin.name,
          action: 'created',
          details: `Created this task and assigned it to ${task.volunteerName}.`,
          statusAfter: task.status,
          createdAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'tasks');
  }
}
