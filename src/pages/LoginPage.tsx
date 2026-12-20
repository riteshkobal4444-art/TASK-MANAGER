import React, { useState } from 'react';
import { Eye, EyeOff, Info, Lock, LogOut, Mail, ShieldAlert } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { useAuth } from '../context/AuthContext';
import {
  loginWithEmail,
  loginWithGoogle,
  mapAuthError,
  sendResetPassword,
} from '../services/authService';

export function LoginPage() {
  const { user, accessDeniedReason, authError, signOut } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [resetLoading, setResetLoading] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);

  // If authenticated with Firebase but not authorized for workspace
  if (user && accessDeniedReason) {
    const heading =
      accessDeniedReason === 'deactivated'
        ? 'Account deactivated'
        : accessDeniedReason === 'unverified'
        ? 'Email verification required'
        : accessDeniedReason === 'pending_invite'
        ? 'Invitation acceptance required'
        : 'Account not invited yet';

    const message =
      accessDeniedReason === 'deactivated'
        ? 'Your Garad Foundation account has been deactivated by an administrator. Contact your administrator if you need access restored.'
        : accessDeniedReason === 'unverified'
        ? 'Please verify your email address before accessing the Garad Foundation workspace.'
        : accessDeniedReason === 'pending_invite'
        ? `Your email (${user.email}) has a pending invitation. Please open the personalized invitation link shared by your Garad Foundation administrator via Gmail or WhatsApp to activate your account first.`
        : `No active invitation was found for ${user.email}. Accounts are created by an administrator — please ask your Garad Foundation admin to add your email in the Volunteers directory.`;

    return (
      <main className="min-h-screen flex flex-col items-center justify-center px-gutter-md py-gutter-xl bg-surface">
        <div className="w-full max-w-[440px] flex flex-col gap-gutter-lg">
          <header className="flex flex-col items-center text-center gap-gutter-sm">
            <BrandMark size="lg" />
            <div className="flex flex-col gap-gutter-xs">
              <h1 className="font-headline text-headline-md text-on-surface">
                Garad Foundation
              </h1>
              <p className="font-body text-body-md text-on-surface-variant">
                Task Management Workspace
              </p>
            </div>
          </header>

          <section className="bg-surface-container-lowest border border-outline-variant rounded-lg p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-md text-center items-center">
            <div className="w-12 h-12 rounded-md bg-warning-container text-warning flex items-center justify-center">
              <ShieldAlert size={24} aria-hidden="true" />
            </div>
            <h2 className="font-headline text-headline-sm text-on-surface">{heading}</h2>
            <p className="font-body text-body-sm text-on-surface-variant">{message}</p>
            <button
              type="button"
              onClick={() => void signOut()}
              className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary hover:bg-brand-blue-hover font-label text-label-lg transition-colors duration-state-change"
            >
              <LogOut size={18} aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </section>
        </div>
      </main>
    );
  }

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!email.trim() || !password) {
      setErrorMsg('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      await loginWithEmail(email, password);
    } catch (error) {
      setErrorMsg(mapAuthError(error));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setGoogleLoading(true);
    try {
      await loginWithGoogle();
    } catch (error) {
      setErrorMsg(mapAuthError(error));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setShowForgotHelp(true);

    const trimmed = email.trim();
    if (!trimmed) {
      setInfoMsg(
        'Enter your email address above and click Forgot password again to send a reset link, or contact your Garad Foundation administrator.'
      );
      return;
    }

    setResetLoading(true);
    try {
      await sendResetPassword(trimmed);
      setInfoMsg(
        `If an email/password account exists for ${trimmed}, a password reset link has been sent. You can also sign in with Google.`
      );
    } catch (error) {
      setErrorMsg(mapAuthError(error));
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-gutter-md py-gutter-xl bg-surface">
      <div className="w-full max-w-[420px] flex flex-col gap-gutter-lg">
        {/* Brand Header */}
        <header className="flex flex-col items-center text-center gap-gutter-sm">
          <BrandMark size="lg" />
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-md text-on-surface">
              Garad Foundation
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Task Management Workspace
            </p>
          </div>
        </header>

        {/* Sign In Card */}
        <section className="bg-surface-container-lowest border border-outline-variant rounded-lg p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-sm text-on-surface">
              Sign in to your account
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Enter your foundation credentials to view and update tasks.
            </p>
          </div>

          {(errorMsg || authError) && (
            <FeedbackBanner
              variant="error"
              message={errorMsg || authError || ''}
              onDismiss={() => setErrorMsg(null)}
            />
          )}

          {infoMsg && (
            <FeedbackBanner
              variant="info"
              message={infoMsg}
              onDismiss={() => setInfoMsg(null)}
            />
          )}

          {/* Google Sign-In (provisioned provider) */}
          <button
            type="button"
            onClick={() => void handleGoogleSignIn()}
            disabled={googleLoading || submitting}
            className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low disabled:opacity-60 font-label text-label-lg transition-colors duration-state-change"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
            <span>{googleLoading ? 'Signing in...' : 'Continue with Google'}</span>
          </button>

          <div className="flex items-center gap-gutter-sm" aria-hidden="true">
            <div className="h-px flex-1 bg-outline-variant" />
            <span className="font-label text-label-sm text-on-surface-variant">or</span>
            <div className="h-px flex-1 bg-outline-variant" />
          </div>

          <form onSubmit={(e) => void handleEmailSubmit(e)} className="flex flex-col gap-gutter-md">
            {/* Email Field */}
            <label className="flex flex-col gap-gutter-xs w-full">
              <span className="font-label text-label-md text-on-surface">Email address</span>
              <div className="relative flex items-center">
                <Mail
                  size={18}
                  className="text-on-surface-variant absolute left-3 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="email"
                  name="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  inputMode="email"
                  placeholder="name@garadfoundation.org"
                  className="w-full min-h-[44px] pl-10 pr-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-brand-blue focus:ring-2 focus:ring-primary-container focus:outline-none transition-colors duration-state-change"
                />
              </div>
            </label>

            {/* Password Field */}
            <div className="flex flex-col gap-gutter-xs w-full">
              <div className="flex items-center justify-between gap-gutter-sm">
                <label
                  htmlFor="login-password"
                  className="font-label text-label-md text-on-surface"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => void handleForgotPassword()}
                  disabled={resetLoading}
                  className="text-label-md font-label text-primary hover:text-brand-blue-hover focus-visible:outline-none focus-visible:underline disabled:opacity-60"
                >
                  {resetLoading ? 'Sending...' : 'Forgot password?'}
                </button>
              </div>
              <div className="relative flex items-center">
                <Lock
                  size={18}
                  className="text-on-surface-variant absolute left-3 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className="w-full min-h-[44px] pl-10 pr-11 py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-brand-blue focus:ring-2 focus:ring-primary-container focus:outline-none transition-colors duration-state-change"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1.5 w-9 h-9 inline-flex items-center justify-center rounded text-on-surface-variant hover:text-on-surface"
                >
                  {showPassword ? (
                    <EyeOff size={18} aria-hidden="true" />
                  ) : (
                    <Eye size={18} aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {showForgotHelp && !infoMsg && !errorMsg && (
              <div className="rounded bg-primary-container text-on-primary-container px-gutter-md py-gutter-sm flex items-start gap-gutter-sm">
                <Info size={18} className="shrink-0 mt-0.5" aria-hidden="true" />
                <p className="font-body text-body-sm">
                  Contact your Garad Foundation administrator to reset your password or request a new invitation.
                </p>
              </div>
            )}

            {/* Sign In Button */}
            <button
              type="submit"
              disabled={submitting || googleLoading}
              className="w-full inline-flex items-center justify-center min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary hover:bg-brand-blue-hover active:bg-primary disabled:opacity-60 font-label text-label-lg transition-colors duration-state-change mt-gutter-xs"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </section>

        {/* Admin-only Account Notice */}
        <footer className="text-center px-gutter-sm">
          <p className="font-body text-body-sm text-on-surface-variant">
            Accounts are created by an administrator. Invited volunteers can sign in using their authorized email address.
          </p>
        </footer>
      </div>
    </main>
  );
}
