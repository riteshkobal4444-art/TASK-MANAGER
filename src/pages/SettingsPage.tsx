import React, { useState } from 'react';
import { LogOut } from 'lucide-react';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { useAuth } from '../context/AuthContext';
import { formatReadableError } from '../firebase/config';
import { AppLayout } from '../layouts/AppLayout';
import { changeUserPassword, mapAuthError } from '../services/authService';
import { updateOwnDisplayName } from '../services/firestoreService';
import { FIELD_LIMITS, getInitials } from '../utils/validation';

export function SettingsPage() {
  const { user, profile, isAdmin, refreshProfile, signOut } = useAuth();

  const [displayName, setDisplayName] = useState(profile?.name || '');
  const [savingName, setSavingName] = useState(false);
  const [nameMsg, setNameMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const hasPasswordProvider = Boolean(
    user?.providerData.some((p) => p.providerId === 'password')
  );

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setNameMsg(null);
    if (!displayName.trim()) {
      setNameMsg({ type: 'error', text: 'Display name cannot be empty.' });
      return;
    }
    setSavingName(true);
    try {
      await updateOwnDisplayName(profile.uid, displayName);
      await refreshProfile();
      setNameMsg({ type: 'success', text: 'Profile name updated.' });
    } catch (error) {
      setNameMsg({ type: 'error', text: formatReadableError(error) });
    } finally {
      setSavingName(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);

    if (newPassword.length < 8) {
      setPasswordMsg({
        type: 'error',
        text: 'New password must be at least 8 characters long.',
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordMsg({
        type: 'error',
        text: 'New password and confirmation do not match.',
      });
      return;
    }

    setSavingPassword(true);
    try {
      await changeUserPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMsg({ type: 'success', text: 'Password updated successfully.' });
    } catch (error) {
      setPasswordMsg({ type: 'error', text: mapAuthError(error) });
    } finally {
      setSavingPassword(false);
    }
  };

  const initials = getInitials(profile?.name || 'GF');
  const avatarBg = isAdmin ? 'bg-primary text-on-primary' : 'bg-secondary text-on-secondary';

  return (
    <AppLayout maxWidthClass="max-w-2xl">
      <div className="flex flex-col gap-gutter-lg">
        {/* Page Header */}
        <section className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-md lg:text-headline-lg text-on-surface">
            Settings &amp; Profile
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Manage your account details and password.
          </p>
        </section>

        {/* Profile Identity Card */}
        <section className="surface-card rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-md min-w-0">
              <div
                className={`w-12 h-12 rounded-full ${avatarBg} flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_4px_12px_-4px_rgba(0,53,110,0.35)]`}
              >
                <span className="font-title text-title-md">{initials}</span>
              </div>
              <div className="flex flex-col gap-gutter-xs min-w-0">
                <h2 className="font-headline text-headline-sm text-on-surface truncate">
                  {profile?.name || 'Team Member'}
                </h2>
                <p className="font-body text-body-md text-on-surface-variant truncate">
                  {profile?.email}
                </p>
              </div>
            </div>
            <span
              className={`inline-flex items-center px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm shrink-0 ${
                isAdmin
                  ? 'bg-primary-container text-on-primary-container'
                  : 'bg-secondary-container text-on-secondary-container'
              }`}
            >
              {isAdmin ? 'Admin' : 'Volunteer'}
            </span>
          </div>

          <form
            onSubmit={(e) => void handleSaveName(e)}
            className="pt-gutter-md border-t border-outline-variant flex flex-col sm:flex-row sm:items-end gap-gutter-sm"
          >
            <label className="flex-1 flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Display name</span>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.NAME_MAX}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="input-elevated w-full min-h-[44px] px-gutter-md py-gutter-sm rounded-sm text-body-md text-on-surface"
              />
            </label>
            <button
              type="submit"
              disabled={savingName}
              className="btn-secondary min-h-[44px] px-gutter-lg py-gutter-sm rounded-sm text-on-surface disabled:opacity-60 font-label text-label-lg whitespace-nowrap"
            >
              {savingName ? 'Saving...' : 'Save Name'}
            </button>
          </form>
          {nameMsg && (
            <FeedbackBanner
              variant={nameMsg.type}
              message={nameMsg.text}
              onDismiss={() => setNameMsg(null)}
            />
          )}
        </section>

        {/* Change Password Card */}
        <section className="surface-card rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-sm text-on-surface">Change Password</h2>

          {!hasPasswordProvider ? (
            <p className="font-body text-body-sm text-on-surface-variant">
              You are signed in with Google. Manage your password and two-step verification directly through your Google Account settings.
            </p>
          ) : (
            <form
              onSubmit={(e) => void handlePasswordSubmit(e)}
              className="flex flex-col gap-gutter-md"
            >
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Current password
                </span>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="Enter current password"
                  className="input-elevated w-full min-h-[44px] px-gutter-md py-gutter-sm rounded-sm text-body-md text-on-surface"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">New password</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  className="input-elevated w-full min-h-[44px] px-gutter-md py-gutter-sm rounded-sm text-body-md text-on-surface"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Confirm new password
                </span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="Re-enter new password"
                  className="input-elevated w-full min-h-[44px] px-gutter-md py-gutter-sm rounded-sm text-body-md text-on-surface"
                />
              </label>

              {passwordMsg && (
                <FeedbackBanner
                  variant={passwordMsg.type}
                  message={passwordMsg.text}
                  onDismiss={() => setPasswordMsg(null)}
                />
              )}

              <div className="flex items-center justify-end pt-gutter-xs">
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="btn-primary inline-flex items-center justify-center min-h-[44px] px-gutter-lg py-gutter-sm rounded-sm disabled:opacity-60 font-label text-label-lg"
                >
                  {savingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Logout Section */}
        <section className="surface-card rounded-md p-gutter-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-title text-title-md text-on-surface">Sign out of workspace</h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              End your current session on this device.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="btn-press inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-lg py-gutter-sm rounded-sm bg-error-container text-on-error-container border border-error/20 hover:bg-error hover:text-on-error font-label text-label-lg shrink-0 whitespace-nowrap"
          >
            <LogOut size={18} aria-hidden="true" />
            <span>Logout</span>
          </button>
        </section>
      </div>
    </AppLayout>
  );
}
