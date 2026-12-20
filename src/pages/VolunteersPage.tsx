import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Copy,
  Mail,
  MessageCircle,
  Pencil,
  RefreshCw,
  Share2,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { PageLoading } from '../components/LoadingSkeleton';
import { VolunteerStatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { formatReadableError } from '../firebase/config';
import { AppLayout } from '../layouts/AppLayout';
import {
  createVolunteerInvite,
  deleteVolunteerAccount,
  regenerateVolunteerInvite,
  setVolunteerActiveState,
  subscribeAllTasks,
  subscribeVolunteers,
  updateVolunteerProfile,
} from '../services/firestoreService';
import { isBootstrappedAdminEmail, type Task, type VolunteerInvite } from '../types';
import {
  buildGmailComposeUrl,
  buildInviteEmailBody,
  buildInviteUrl,
  buildWhatsAppShareUrl,
  EMAIL_PATTERN,
  FIELD_LIMITS,
  formatTimestamp,
  getInitials,
  INVITE_SUBJECT,
  isInviteExpired,
} from '../utils/validation';

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below for iframe clipboard restrictions
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function VolunteersPage() {
  const { profile, authReady } = useAuth();
  const [volunteers, setVolunteers] = useState<VolunteerInvite[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [inviting, setInviting] = useState(false);

  const [shareInvite, setShareInvite] = useState<VolunteerInvite | null>(null);
  const [copiedField, setCopiedField] = useState<'link' | 'message' | null>(null);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VolunteerInvite | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!deleteTarget) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !deleting) {
        setDeleteTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteTarget, deleting]);

  useEffect(() => {
    if (!authReady || !profile) return;

    const unsubVols = subscribeVolunteers(
      (data) => {
        setVolunteers(data);
        setLoading(false);
      },
      (err) => {
        setErrorMsg(formatReadableError(err));
        setLoading(false);
      }
    );

    const unsubTasks = subscribeAllTasks(
      (data) => setTasks(data),
      () => {
        // Task counts are secondary; keep directory usable
      }
    );

    return () => {
      unsubVols();
      unsubTasks();
    };
  }, [authReady, profile]);

  const countsByEmail = useMemo(() => {
    const map = new Map<string, { assigned: number; completed: number }>();
    for (const t of tasks) {
      const key = t.assignedToEmail.toLowerCase();
      const entry = map.get(key) ?? { assigned: 0, completed: 0 };
      entry.assigned += 1;
      if (t.status === 'Completed') entry.completed += 1;
      map.set(key, entry);
    }
    return map;
  }, [tasks]);

  const handleCancelInviteForm = () => {
    setInviteOpen(false);
    setNewName('');
    setNewEmail('');
    setErrorMsg(null);
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || inviting) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedName = newName.trim();
    const normalizedEmail = newEmail.trim().toLowerCase();

    if (!trimmedName) {
      setErrorMsg('Please enter the volunteer\'s full name.');
      return;
    }
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    const existingLocal = volunteers.find(
      (v) => v.email.toLowerCase() === normalizedEmail
    );
    if (existingLocal) {
      setErrorMsg(
        `An account or invitation already exists for ${normalizedEmail} (${existingLocal.status}).`
      );
      return;
    }

    setInviting(true);
    try {
      const created = await createVolunteerInvite({
        name: trimmedName,
        email: normalizedEmail,
        adminUid: profile.uid,
      });
      setNewName('');
      setNewEmail('');
      setInviteOpen(false);
      setShareInvite(created);
      setCopiedField(null);
      setSuccessMsg(
        `Invitation link ready for ${created.name} (${created.email}). Share it below via Gmail or WhatsApp — no email was sent automatically.`
      );
    } catch (error) {
      setErrorMsg(formatReadableError(error));
    } finally {
      setInviting(false);
    }
  };

  const handleOpenShare = async (invite: VolunteerInvite) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setCopiedField(null);
    if (invite.inviteToken && !isInviteExpired(invite.expiresAt)) {
      setShareInvite(invite);
      return;
    }
    await handleRegenerateInvite(invite);
  };

  const handleRegenerateInvite = async (invite: VolunteerInvite) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setCopiedField(null);
    setRegeneratingId(invite.inviteId);
    try {
      const updated = await regenerateVolunteerInvite(invite);
      setShareInvite(updated);
      setSuccessMsg(
        `Generated a new invitation link for ${updated.name}. Any previous link has been invalidated.`
      );
    } catch (error) {
      setErrorMsg(formatReadableError(error));
    } finally {
      setRegeneratingId(null);
    }
  };

  const handleCopy = async (text: string, field: 'link' | 'message') => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedField(field);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 2200);
    } else {
      setErrorMsg('Unable to copy automatically. Please select and copy the text manually.');
    }
  };

  const handleSaveEdit = async (invite: VolunteerInvite) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyId(invite.inviteId);
    try {
      await updateVolunteerProfile({ invite, name: editName });
      setEditingId(null);
      setSuccessMsg(`Updated name for ${invite.email}.`);
    } catch (error) {
      setErrorMsg(formatReadableError(error));
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (invite: VolunteerInvite) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyId(invite.inviteId);
    try {
      await setVolunteerActiveState({ invite, active: !invite.active });
      setSuccessMsg(
        !invite.active
          ? `${invite.name} reactivated.`
          : `${invite.name} deactivated. Their task history remains intact.`
      );
      if (invite.active && shareInvite?.inviteId === invite.inviteId) {
        setShareInvite(null);
      }
    } catch (error) {
      setErrorMsg(formatReadableError(error));
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!profile || !deleteTarget || deleting) return;
    const target = deleteTarget;
    setErrorMsg(null);
    setSuccessMsg(null);
    setDeleting(true);
    setBusyId(target.inviteId);
    try {
      await deleteVolunteerAccount({
        invite: target,
        currentAdminUid: profile.uid,
      });
      if (shareInvite?.inviteId === target.inviteId) {
        setShareInvite(null);
      }
      if (editingId === target.inviteId) {
        setEditingId(null);
      }
      setDeleteTarget(null);
      const authNote = target.acceptedUid
        ? ' Note: if you also want to remove the login credential from Firebase Authentication, delete it manually in Firebase Console.'
        : '';
      setSuccessMsg(
        `Deleted ${target.name} (${target.email}) from the workspace directory. All historical tasks, remarks, and activity logs have been preserved, and this email can be added again anytime.${authNote}`
      );
    } catch (error) {
      setErrorMsg(formatReadableError(error));
    } finally {
      setDeleting(false);
      setBusyId(null);
    }
  };

  const shareUrl =
    shareInvite && shareInvite.inviteToken
      ? buildInviteUrl(shareInvite.inviteId, shareInvite.inviteToken)
      : '';
  const shareEmailBody =
    shareInvite && shareUrl ? buildInviteEmailBody(shareInvite.name, shareUrl) : '';
  const gmailComposeUrl =
    shareInvite && shareUrl
      ? buildGmailComposeUrl(shareInvite.email, shareInvite.name, shareUrl)
      : '';
  const whatsAppShareUrl =
    shareInvite && shareUrl ? buildWhatsAppShareUrl(shareInvite.name, shareUrl) : '';

  return (
    <AppLayout maxWidthClass="max-w-6xl">
      {loading ? (
        <PageLoading label="Loading volunteers..." />
      ) : (
        <div className="flex flex-col gap-gutter-lg">
          {/* Page Header */}
          <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <h1 className="font-headline text-headline-md lg:text-headline-lg text-on-surface">
                Volunteers
              </h1>
              <p className="font-body text-body-md text-on-surface-variant">
                Add authorized volunteers, manage account access, and monitor task completion.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setInviteOpen((prev) => !prev)}
              className="btn-primary inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-md py-gutter-sm rounded-sm font-label text-label-lg whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <UserPlus size={19} aria-hidden="true" />
              <span>Add Volunteer</span>
            </button>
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

          {/* Add Volunteer Form (Strictly 2 fields: Full Name & Email Address) */}
          {inviteOpen && (
            <section className="surface-card animate-panel-enter rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm">
                <div className="flex flex-col gap-0.5">
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Add Volunteer
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Role is automatically set to Volunteer. A personalized single-use invitation link will be generated for you to share.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCancelInviteForm}
                  aria-label="Close invitation form"
                  className="w-9 h-9 inline-flex items-center justify-center rounded text-on-surface-variant hover:bg-surface-container-low shrink-0"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
              <form
                onSubmit={(e) => void handleInviteSubmit(e)}
                className="flex flex-col gap-gutter-md"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-on-surface">
                      Full Name <span className="text-error">*</span>
                    </span>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.NAME_MAX}
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="e.g., Meera Joshi"
                      className="input-elevated w-full min-h-[44px] px-gutter-md py-gutter-sm rounded-sm text-body-md text-on-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-on-surface">
                      Email Address <span className="text-error">*</span>
                    </span>
                    <input
                      type="email"
                      required
                      maxLength={FIELD_LIMITS.EMAIL_MAX}
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="meera.j@example.com"
                      className="input-elevated w-full min-h-[44px] px-gutter-md py-gutter-sm rounded-sm text-body-md text-on-surface"
                    />
                  </label>
                </div>
                <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-gutter-sm">
                  <button
                    type="button"
                    onClick={handleCancelInviteForm}
                    disabled={inviting}
                    className="btn-secondary min-h-[44px] px-gutter-lg py-gutter-sm rounded-sm disabled:opacity-60 font-label text-label-lg text-on-surface whitespace-nowrap"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={inviting}
                    className="btn-primary min-h-[44px] px-gutter-lg py-gutter-sm rounded-sm disabled:opacity-60 font-label text-label-lg whitespace-nowrap"
                  >
                    {inviting ? 'Creating...' : 'Send Invitation'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Share Personalized Invitation Panel */}
          {shareInvite && shareUrl && (
            <section
              aria-label="Share personalized invitation"
              className="surface-card animate-panel-enter border-brand-blue/50 rounded-md p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div className="flex items-start justify-between gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs min-w-0">
                  <div className="flex items-center gap-gutter-sm flex-wrap">
                    <h2 className="font-headline text-headline-sm text-on-surface">
                      Share Personalized Invitation
                    </h2>
                    <VolunteerStatusBadge status={shareInvite.status} />
                  </div>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Send this single-use link to{' '}
                    <span className="font-title text-on-surface">{shareInvite.name}</span> (
                    {shareInvite.email}).{' '}
                    {shareInvite.expiresAt
                      ? `Expires ${formatTimestamp(shareInvite.expiresAt)}.`
                      : 'Expires 7 days after creation.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShareInvite(null)}
                  aria-label="Close share panel"
                  className="w-9 h-9 inline-flex items-center justify-center rounded text-on-surface-variant hover:bg-surface-container-low shrink-0"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              {/* Invitation Link Input + Copy */}
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="share-invite-url"
                  className="font-label text-label-md text-on-surface"
                >
                  Unique Invitation Link
                </label>
                <div className="flex flex-col sm:flex-row gap-gutter-sm">
                  <input
                    id="share-invite-url"
                    type="text"
                    readOnly
                    value={shareUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="flex-1 min-h-[44px] px-gutter-md py-gutter-sm rounded bg-surface-container-low border border-outline-variant font-mono text-mono-sm text-on-surface focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopy(shareUrl, 'link')}
                    className="btn-primary inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-md py-gutter-sm rounded-sm font-label text-label-md whitespace-nowrap"
                  >
                    {copiedField === 'link' ? (
                      <>
                        <Check size={17} aria-hidden="true" />
                        <span>Link Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy size={17} aria-hidden="true" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Share Channels */}
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <a
                  href={gmailComposeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary inline-flex items-center justify-center gap-gutter-sm min-h-[40px] px-gutter-md py-gutter-xs rounded-sm font-label text-label-md text-on-surface whitespace-nowrap"
                >
                  <Mail size={16} aria-hidden="true" />
                  <span>Share via Gmail</span>
                </a>
                <a
                  href={whatsAppShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary inline-flex items-center justify-center gap-gutter-sm min-h-[40px] px-gutter-md py-gutter-xs rounded-sm font-label text-label-md text-on-surface whitespace-nowrap"
                >
                  <MessageCircle size={16} aria-hidden="true" />
                  <span>Share via WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(`Subject: ${INVITE_SUBJECT}\n\n${shareEmailBody}`, 'message')
                  }
                  className="btn-secondary inline-flex items-center justify-center gap-gutter-sm min-h-[40px] px-gutter-md py-gutter-xs rounded-sm font-label text-label-md text-on-surface whitespace-nowrap"
                >
                  {copiedField === 'message' ? (
                    <>
                      <Check size={16} aria-hidden="true" />
                      <span>Message Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy size={16} aria-hidden="true" />
                      <span>Copy Full Message</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={regeneratingId === shareInvite.inviteId}
                  onClick={() => void handleRegenerateInvite(shareInvite)}
                  className="inline-flex items-center justify-center gap-gutter-sm min-h-[40px] px-gutter-md py-gutter-xs rounded text-primary hover:bg-primary-container disabled:opacity-60 font-label text-label-md whitespace-nowrap transition-colors duration-state-change"
                >
                  <RefreshCw size={16} aria-hidden="true" />
                  <span>
                    {regeneratingId === shareInvite.inviteId
                      ? 'Regenerating...'
                      : 'Regenerate Link'}
                  </span>
                </button>
              </div>

              {/* Message Preview */}
              <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Message Preview — Subject: {INVITE_SUBJECT}
                </span>
                <pre className="font-body text-body-sm text-on-surface whitespace-pre-wrap break-words max-h-48 overflow-y-auto">
                  {shareEmailBody}
                </pre>
              </div>

              <p className="font-body text-body-sm text-on-surface-variant">
                This link works once and expires after 7 days. Regenerating the link immediately replaces any link you shared earlier.
              </p>
            </section>
          )}

          {volunteers.length === 0 ? (
            <div className="surface-card rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-sm animate-panel-enter">
              <Users size={28} className="text-on-surface-variant" aria-hidden="true" />
              <p className="font-title text-title-md text-on-surface">No volunteers yet</p>
              <p className="font-body text-body-sm text-on-surface-variant">
                Click Add Volunteer above to authorize your first team member.
              </p>
            </div>
          ) : (
            <>
              {/* Desktop Table View */}
              <section className="hidden lg:block" aria-label="Volunteer directory table">
                <div className="surface-card rounded-md overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-gradient-to-b from-[#faf9f6] to-[#f2f1ec] border-b border-outline-variant/80">
                      <tr>
                        <th scope="col" className="px-gutter-lg py-gutter-sm">
                          <span className="font-label text-label-md text-on-surface-variant">
                            Volunteer
                          </span>
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm">
                          <span className="font-label text-label-md text-on-surface-variant">
                            Email
                          </span>
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm">
                          <span className="font-label text-label-md text-on-surface-variant">
                            Status
                          </span>
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm">
                          <span className="font-label text-label-md text-on-surface-variant">
                            Assigned
                          </span>
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm">
                          <span className="font-label text-label-md text-on-surface-variant">
                            Completed
                          </span>
                        </th>
                        <th scope="col" className="px-gutter-lg py-gutter-sm text-right">
                          <span className="font-label text-label-md text-on-surface-variant">
                            Actions
                          </span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {volunteers.map((v) => {
                        const counts = countsByEmail.get(v.email.toLowerCase()) ?? {
                          assigned: 0,
                          completed: 0,
                        };
                        const isEditingRow = editingId === v.inviteId;
                        const isBusy = busyId === v.inviteId;
                        const avatarColor =
                          v.status === 'Active'
                            ? 'bg-secondary-container text-on-secondary-container'
                            : v.status === 'Invited'
                            ? 'bg-primary-container text-on-primary-container'
                            : 'bg-neutral-container text-on-neutral-container';

                        return (
                          <tr
                            key={v.inviteId}
                            className="hover:bg-surface-container-low transition-colors duration-state-change"
                          >
                            <td className="px-gutter-lg py-gutter-md">
                              <div className="flex items-center gap-gutter-sm">
                                <div
                                  className={`w-8 h-8 rounded-full ${avatarColor} flex items-center justify-center shrink-0`}
                                >
                                  <span className="font-label text-label-sm">
                                    {getInitials(v.name)}
                                  </span>
                                </div>
                                {isEditingRow ? (
                                  <input
                                    type="text"
                                    value={editName}
                                    onChange={(e) => setEditName(e.target.value)}
                                    maxLength={FIELD_LIMITS.NAME_MAX}
                                    aria-label="Edit volunteer name"
                                    className="min-h-[36px] px-gutter-sm rounded border border-brand-blue bg-surface-container-lowest text-body-md text-on-surface focus:outline-none"
                                  />
                                ) : (
                                  <span className="font-title text-title-md text-on-surface">
                                    {v.name}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-gutter-md py-gutter-md">
                              <span className="font-body text-body-md text-on-surface-variant">
                                {v.email}
                              </span>
                            </td>
                            <td className="px-gutter-md py-gutter-md">
                              <VolunteerStatusBadge status={v.status} />
                            </td>
                            <td className="px-gutter-md py-gutter-md">
                              <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                                {counts.assigned}
                              </span>
                            </td>
                            <td className="px-gutter-md py-gutter-md">
                              <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                                {counts.completed}
                              </span>
                            </td>
                            <td className="px-gutter-lg py-gutter-md">
                              <div className="flex items-center justify-end gap-gutter-xs">
                                {isEditingRow ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => void handleSaveEdit(v)}
                                      aria-label="Save name"
                                      className="inline-flex items-center justify-center w-9 h-9 rounded bg-primary text-on-primary hover:bg-brand-blue-hover disabled:opacity-60"
                                    >
                                      <Check size={16} aria-hidden="true" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => setEditingId(null)}
                                      aria-label="Cancel edit"
                                      className="inline-flex items-center justify-center w-9 h-9 rounded border border-outline-variant bg-surface-container-lowest text-on-surface-variant"
                                    >
                                      <X size={16} aria-hidden="true" />
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    {v.status === 'Invited' && v.active && (
                                      <button
                                        type="button"
                                        disabled={isBusy || regeneratingId === v.inviteId}
                                        onClick={() => void handleOpenShare(v)}
                                        className="min-h-[36px] inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded text-primary hover:bg-primary-container font-label text-label-md whitespace-nowrap disabled:opacity-60 transition-colors duration-state-change"
                                      >
                                        <Share2 size={15} aria-hidden="true" />
                                        <span>
                                          {regeneratingId === v.inviteId
                                            ? 'Preparing...'
                                            : isInviteExpired(v.expiresAt) || !v.inviteToken
                                            ? 'Resend'
                                            : 'Share Invite'}
                                        </span>
                                      </button>
                                    )}
                                    <Link
                                      to={`/tasks?volunteer=${encodeURIComponent(v.email.toLowerCase())}`}
                                      className="min-h-[36px] inline-flex items-center px-gutter-sm py-gutter-xs rounded text-primary hover:bg-primary-container font-label text-label-md whitespace-nowrap transition-colors duration-state-change"
                                    >
                                      Tasks
                                    </Link>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => {
                                        setEditingId(v.inviteId);
                                        setEditName(v.name);
                                      }}
                                      aria-label={`Edit ${v.name}`}
                                      className="inline-flex items-center justify-center w-9 h-9 rounded text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                                    >
                                      <Pencil size={16} aria-hidden="true" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => void handleToggleActive(v)}
                                      className="min-h-[36px] px-gutter-sm py-gutter-xs rounded border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low font-label text-label-md text-on-surface whitespace-nowrap disabled:opacity-60"
                                    >
                                      {v.active ? 'Deactivate' : 'Activate'}
                                    </button>
                                    {v.acceptedUid !== profile?.uid && (
                                      <button
                                        type="button"
                                        disabled={isBusy || deleting}
                                        onClick={() => {
                                          setErrorMsg(null);
                                          setDeleteTarget(v);
                                        }}
                                        aria-label={`Delete account for ${v.name}`}
                                        title="Delete account"
                                        className="inline-flex items-center justify-center w-9 h-9 rounded text-error hover:bg-error-container/70 disabled:opacity-60 transition-colors"
                                      >
                                        <Trash2 size={16} aria-hidden="true" />
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Mobile Stacked Cards View */}
              <section
                className="lg:hidden flex flex-col gap-gutter-sm"
                aria-label="Volunteer directory cards"
              >
                {volunteers.map((v) => {
                  const counts = countsByEmail.get(v.email.toLowerCase()) ?? {
                    assigned: 0,
                    completed: 0,
                  };
                  const isBusy = busyId === v.inviteId;
                  const isEditingCard = editingId === v.inviteId;
                  return (
                    <article
                      key={v.inviteId}
                      className="surface-card surface-card-interactive rounded-md p-gutter-md flex flex-col gap-gutter-sm"
                    >
                      <div className="flex items-start justify-between gap-gutter-sm">
                        <div className="flex flex-col min-w-0 flex-1">
                          {isEditingCard ? (
                            <div className="flex items-center gap-gutter-xs">
                              <input
                                type="text"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                maxLength={FIELD_LIMITS.NAME_MAX}
                                aria-label="Edit volunteer name"
                                className="min-h-[38px] w-full px-gutter-sm rounded border border-brand-blue bg-surface-container-lowest text-body-md text-on-surface focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleSaveEdit(v)}
                                aria-label="Save name"
                                className="inline-flex items-center justify-center w-9 h-9 rounded bg-primary text-on-primary shrink-0 disabled:opacity-60"
                              >
                                <Check size={16} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setEditingId(null)}
                                aria-label="Cancel edit"
                                className="inline-flex items-center justify-center w-9 h-9 rounded border border-outline-variant bg-surface-container-lowest text-on-surface-variant shrink-0"
                              >
                                <X size={16} aria-hidden="true" />
                              </button>
                            </div>
                          ) : (
                            <h2 className="font-title text-title-md text-on-surface truncate">
                              {v.name}
                            </h2>
                          )}
                          <span className="font-body text-body-sm text-on-surface-variant truncate">
                            {v.email}
                          </span>
                        </div>
                        {!isEditingCard && <VolunteerStatusBadge status={v.status} />}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-outline-variant">
                        <div className="flex items-center gap-gutter-md">
                          <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                            Assigned: {counts.assigned}
                          </span>
                          <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                            Completed: {counts.completed}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-gutter-xs">
                          {v.status === 'Invited' && v.active && (
                            <button
                              type="button"
                              disabled={isBusy || regeneratingId === v.inviteId}
                              onClick={() => void handleOpenShare(v)}
                              className="min-h-[36px] inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded text-primary hover:bg-primary-container font-label text-label-md whitespace-nowrap disabled:opacity-60"
                            >
                              <Share2 size={15} aria-hidden="true" />
                              <span>
                                {regeneratingId === v.inviteId
                                  ? 'Preparing...'
                                  : isInviteExpired(v.expiresAt) || !v.inviteToken
                                  ? 'Resend'
                                  : 'Share Invite'}
                              </span>
                            </button>
                          )}
                          <Link
                            to={`/tasks?volunteer=${encodeURIComponent(v.email.toLowerCase())}`}
                            className="min-h-[36px] inline-flex items-center px-gutter-sm py-gutter-xs rounded text-primary hover:bg-primary-container font-label text-label-md whitespace-nowrap"
                          >
                            Tasks
                          </Link>
                          {!isEditingCard && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setEditingId(v.inviteId);
                                setEditName(v.name);
                              }}
                              aria-label={`Edit ${v.name}`}
                              className="inline-flex items-center justify-center w-9 h-9 rounded text-on-surface-variant hover:bg-surface-container"
                            >
                              <Pencil size={16} aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleActive(v)}
                            className="min-h-[36px] px-gutter-sm py-gutter-xs rounded border border-outline-variant bg-surface-container-lowest font-label text-label-md text-on-surface whitespace-nowrap disabled:opacity-60"
                          >
                            {v.active ? 'Deactivate' : 'Activate'}
                          </button>
                          {v.acceptedUid !== profile?.uid && (
                            <button
                              type="button"
                              disabled={isBusy || deleting}
                              onClick={() => {
                                setErrorMsg(null);
                                setDeleteTarget(v);
                              }}
                              aria-label={`Delete account for ${v.name}`}
                              className="min-h-[36px] inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded border border-error/25 bg-error-container/40 text-error font-label text-label-md whitespace-nowrap disabled:opacity-60"
                            >
                              <Trash2 size={15} aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </section>
            </>
          )}

          {/* Delete Volunteer Confirmation Dialog */}
          {deleteTarget && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md bg-on-surface/45 backdrop-blur-[2px]"
              onClick={() => {
                if (!deleting) setDeleteTarget(null);
              }}
            >
              <div
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="delete-volunteer-title"
                aria-describedby="delete-volunteer-desc"
                onClick={(e) => e.stopPropagation()}
                className="surface-card animate-panel-enter w-full max-w-[460px] rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
              >
                <div className="flex items-start gap-gutter-sm">
                  <span className="w-10 h-10 rounded-full bg-error-container text-error inline-flex items-center justify-center shrink-0 border border-error/15">
                    <AlertTriangle size={20} aria-hidden="true" />
                  </span>
                  <div className="flex flex-col gap-1 min-w-0">
                    <h2
                      id="delete-volunteer-title"
                      className="font-headline text-headline-sm text-on-surface"
                    >
                      Delete volunteer account?
                    </h2>
                    <p
                      id="delete-volunteer-desc"
                      className="font-body text-body-sm text-on-surface-variant"
                    >
                      This removes{' '}
                      <strong className="text-on-surface">{deleteTarget.name}</strong> (
                      <span className="break-all">{deleteTarget.email}</span>) from the
                      volunteer directory and revokes their workspace access immediately.
                    </p>
                  </div>
                </div>

                <div className="rounded-sm bg-surface-container-low border border-outline-variant/70 p-gutter-sm flex flex-col gap-1.5 font-body text-body-sm text-on-surface-variant">
                  <p>
                    <strong className="text-on-surface">Preserved:</strong> All historical
                    tasks (
                    <span className="tabular-nums">
                      {countsByEmail.get(deleteTarget.email.toLowerCase())?.assigned ?? 0}
                    </span>{' '}
                    assigned), remarks, and activity logs remain intact.
                  </p>
                  <p>
                    <strong className="text-on-surface">Re-adding email:</strong> You can
                    invite this same email address again later as a new volunteer.
                  </p>
                  {deleteTarget.acceptedUid && (
                    <p>
                      <strong className="text-on-surface">Firebase Auth:</strong> This
                      app does not delete the underlying Firebase Authentication login
                      record from the browser. Remove it in Firebase Console only if you
                      no longer want the login credential to exist.
                    </p>
                  )}
                </div>

                {isBootstrappedAdminEmail(deleteTarget.email) && (
                  <div className="rounded-sm bg-warning-container/70 border border-warning/25 p-gutter-sm font-body text-body-sm text-on-warning-container">
                    <strong>Note:</strong> This email is configured as a bootstrapped
                    Admin account. Deleting this old volunteer record allows it to
                    re-initialize cleanly as an Admin on its next verified sign-in
                    (keeping all tasks and activity logs). If you prefer to keep the
                    original profile metadata unchanged, reactivate and update its role
                    in Firebase Console instead.
                  </div>
                )}

                <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-gutter-xs pt-gutter-xs">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => setDeleteTarget(null)}
                    className="btn-secondary btn-press min-h-[42px] px-gutter-md rounded-sm font-label text-label-md text-on-surface disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => void handleConfirmDelete()}
                    className="btn-press inline-flex items-center justify-center gap-gutter-xs min-h-[42px] px-gutter-md rounded-sm bg-error text-on-error hover:opacity-95 font-label text-label-md disabled:opacity-60"
                  >
                    <Trash2 size={16} aria-hidden="true" />
                    <span>{deleting ? 'Deleting...' : 'Delete Account'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </AppLayout>
  );
}
