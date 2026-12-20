import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { useAuth } from '../context/AuthContext';
import { formatReadableError } from '../firebase/config';
import {
  loginWithEmail,
  loginWithGoogle,
  mapAuthError,
  registerWithEmailAndPassword,
  reloadCurrentUser,
  resendVerificationEmail,
} from '../services/authService';
import { acceptVolunteerInvitation } from '../services/firestoreService';

export function InviteAcceptPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, profile, authReady, refreshProfile, signOut } = useAuth();

  const inviteId = (searchParams.get('id') || '').trim();
  const token = (searchParams.get('token') || '').trim();
  const hasValidParams = inviteId.length > 0 && token.length >= 16;

  const [googleLoading, setGoogleLoading] = useState(false);
  const [activating, setActivating] = useState(false);
  const [activated, setActivated] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [showEmailForm, setShowEmailForm] = useState(false);
  const [emailMode, setEmailMode] = useState<'register' | 'signin'>('register');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailSubmitting, setEmailSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [checkingVerification, setCheckingVerification] = useState(false);

  // If the signed-in user already has an active profile and isn't mid-activation, route them to workspace
  useEffect(() => {
    if (authReady && profile && profile.active && !activated && !activating) {
      navigate(profile.role === 'admin' ? '/dashboard' : '/my-tasks', { replace: true });
    }
  }, [authReady, profile, activated, activating, navigate]);

  const attemptActivation = async (firebaseUser: {
    uid: string;
    email: string | null;
    displayName: string | null;
    emailVerified: boolean;
  }) => {
    if (!hasValidParams) return;
    if (!firebaseUser.email) {
      setErrorMsg('Your account does not have an email address associated with it.');
      return;
    }
    if (!firebaseUser.emailVerified) {
      setInfoMsg(
        `We sent a verification link to ${firebaseUser.email}. Open that email, click the link to verify your address, and then click "I've Verified My Email" below.`
      );
      return;
    }

    setErrorMsg(null);
    setInfoMsg(null);
    setActivating(true);
    try {
      await acceptVolunteerInvitation({
        inviteId,
        token,
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        displayName: firebaseUser.displayName || fullName.trim(),
        emailVerified: firebaseUser.emailVerified,
      });
      await refreshProfile();
      setActivated(true);
      window.setTimeout(() => {
        navigate('/my-tasks', { replace: true });
      }, 1200);
    } catch (error) {
      setErrorMsg(formatReadableError(error));
    } finally {
      setActivating(false);
    }
  };

  // Automatically attempt activation once a verified user is present without an active profile
  useEffect(() => {
    if (
      !authReady ||
      !hasValidParams ||
      !user ||
      profile ||
      activated ||
      activating ||
      errorMsg
    ) {
      return;
    }
    if (user.emailVerified) {
      void attemptActivation(user);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user, profile, hasValidParams]);

  const handleGoogleAccept = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setGoogleLoading(true);
    try {
      const signedIn = await loginWithGoogle();
      await attemptActivation(signedIn);
    } catch (error) {
      setErrorMsg(mapAuthError(error));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setErrorMsg('Please enter your invited email address and password.');
      return;
    }

    if (emailMode === 'register') {
      if (password.length < 8) {
        setErrorMsg('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match. Please re-enter them.');
        return;
      }
    }

    setEmailSubmitting(true);
    try {
      if (emailMode === 'register') {
        const createdUser = await registerWithEmailAndPassword(
          trimmedEmail,
          password,
          fullName.trim() || undefined
        );
        setPassword('');
        setConfirmPassword('');
        setInfoMsg(
          `Account created for ${createdUser.email}. We sent a verification link to your inbox — please verify your email, then click "I've Verified My Email" below to activate your invitation.`
        );
      } else {
        const signedIn = await loginWithEmail(trimmedEmail, password);
        setPassword('');
        await attemptActivation(signedIn);
      }
    } catch (error) {
      setErrorMsg(mapAuthError(error));
    } finally {
      setEmailSubmitting(false);
    }
  };

  const handleCheckVerification = async () => {
    setErrorMsg(null);
    setCheckingVerification(true);
    try {
      const refreshed = await reloadCurrentUser();
      if (!refreshed) {
        setErrorMsg('Your session expired. Please sign in again.');
        return;
      }
      if (!refreshed.emailVerified) {
        setInfoMsg(
          `Email ${refreshed.email} is not verified yet. Please click the verification link in your inbox (check spam/junk folder too), then try again.`
        );
        return;
      }
      await attemptActivation(refreshed);
    } catch (error) {
      setErrorMsg(mapAuthError(error));
    } finally {
      setCheckingVerification(false);
    }
  };

  const handleResendVerification = async () => {
    setErrorMsg(null);
    setResending(true);
    try {
      await resendVerificationEmail();
      setInfoMsg('Verification email resent. Please check your inbox and spam folder.');
    } catch (error) {
      setErrorMsg(mapAuthError(error));
    } finally {
      setResending(false);
    }
  };

  const handleSwitchAccount = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    await signOut();
  };

  if (!hasValidParams) {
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
            <div className="w-12 h-12 rounded-md bg-error-container text-error flex items-center justify-center">
              <ShieldAlert size={24} aria-hidden="true" />
            </div>
            <h2 className="font-headline text-headline-sm text-on-surface">
              Invalid invitation link
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              This invitation link is incomplete or corrupted. Please open the full link shared by your Garad Foundation administrator, or request a new invitation.
            </p>
            <Link
              to="/login"
              className="w-full inline-flex items-center justify-center min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary hover:bg-brand-blue-hover font-label text-label-lg transition-colors duration-state-change"
            >
              Go to Sign In
            </Link>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-gutter-md py-gutter-xl bg-surface">
      <div className="w-full max-w-[440px] flex flex-col gap-gutter-lg">
        {/* Brand Header */}
        <header className="flex flex-col items-center text-center gap-gutter-sm">
          <BrandMark size="lg" />
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-md text-on-surface">
              Garad Foundation
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Volunteer Team Invitation
            </p>
          </div>
        </header>

        <section className="bg-surface-container-lowest border border-outline-variant rounded-lg p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg">
          {activated ? (
            <div className="flex flex-col items-center text-center gap-gutter-md py-gutter-sm">
              <div className="w-12 h-12 rounded-md bg-success-container text-success flex items-center justify-center">
                <CheckCircle2 size={26} aria-hidden="true" />
              </div>
              <h2 className="font-headline text-headline-sm text-on-surface">
                Welcome to Garad Foundation!
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Your volunteer account is now active. Taking you to your tasks...
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Accept your invitation
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Sign in with the exact invited email address to activate your volunteer workspace account.
                </p>
              </div>

              {errorMsg && (
                <FeedbackBanner
                  variant="error"
                  message={errorMsg}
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

              {activating && (
                <FeedbackBanner
                  variant="info"
                  message="Activating your volunteer account..."
                />
              )}

              {/* Signed-in state (e.g., waiting for email verification or signed in with wrong email) */}
              {user && !profile ? (
                <div className="flex flex-col gap-gutter-md">
                  <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Signed in as
                    </span>
                    <span className="font-title text-title-sm text-on-surface break-all">
                      {user.email}
                    </span>
                    <span className="font-body text-body-sm text-on-surface-variant">
                      {user.emailVerified
                        ? 'Email verified'
                        : 'Email verification pending'}
                    </span>
                  </div>

                  {!user.emailVerified ? (
                    <div className="flex flex-col gap-gutter-sm">
                      <button
                        type="button"
                        onClick={() => void handleCheckVerification()}
                        disabled={checkingVerification || activating}
                        className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary hover:bg-brand-blue-hover disabled:opacity-60 font-label text-label-lg transition-colors duration-state-change"
                      >
                        <RefreshCw size={18} aria-hidden="true" />
                        <span>
                          {checkingVerification
                            ? 'Checking...'
                            : "I've Verified My Email"}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResendVerification()}
                        disabled={resending}
                        className="w-full inline-flex items-center justify-center min-h-[44px] px-gutter-lg py-gutter-sm rounded border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low disabled:opacity-60 font-label text-label-md text-on-surface transition-colors duration-state-change"
                      >
                        {resending ? 'Sending...' : 'Resend Verification Email'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void attemptActivation(user)}
                      disabled={activating}
                      className="w-full inline-flex items-center justify-center min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary hover:bg-brand-blue-hover disabled:opacity-60 font-label text-label-lg transition-colors duration-state-change"
                    >
                      {activating ? 'Activating...' : 'Retry Activation'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleSwitchAccount()}
                    className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg py-gutter-sm rounded border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low font-label text-label-md text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
                  >
                    <LogOut size={16} aria-hidden="true" />
                    <span>Sign Out & Use a Different Account</span>
                  </button>
                </div>
              ) : (
                <>
                  {/* Primary: Google Sign-In */}
                  <button
                    type="button"
                    onClick={() => void handleGoogleAccept()}
                    disabled={googleLoading || emailSubmitting || activating}
                    className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary hover:bg-brand-blue-hover disabled:opacity-60 font-label text-label-lg transition-colors duration-state-change"
                  >
                    <span className="w-5 h-5 rounded-sm bg-surface-container-lowest inline-flex items-center justify-center shrink-0">
                      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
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
                    </span>
                    <span>
                      {googleLoading
                        ? 'Continuing...'
                        : 'Accept Invitation & Continue with Google'}
                    </span>
                  </button>

                  <p className="font-body text-body-sm text-on-surface-variant text-center">
                    Fastest option — verifies your email automatically.
                  </p>

                  {/* Secondary expandable: Email & Password setup */}
                  <div className="border-t border-outline-variant pt-gutter-md flex flex-col gap-gutter-md">
                    <button
                      type="button"
                      onClick={() => setShowEmailForm((prev) => !prev)}
                      className="w-full inline-flex items-center justify-between gap-gutter-sm text-label-md font-label text-on-surface-variant hover:text-on-surface py-gutter-xs"
                    >
                      <span>Or set up with email and password</span>
                      {showEmailForm ? (
                        <ChevronUp size={18} aria-hidden="true" />
                      ) : (
                        <ChevronDown size={18} aria-hidden="true" />
                      )}
                    </button>

                    {showEmailForm && (
                      <form
                        onSubmit={(e) => void handleEmailSubmit(e)}
                        className="flex flex-col gap-gutter-md"
                      >
                        <div className="grid grid-cols-2 gap-gutter-xs p-1 rounded bg-surface-container-low border border-outline-variant">
                          <button
                            type="button"
                            onClick={() => {
                              setEmailMode('register');
                              setErrorMsg(null);
                            }}
                            className={`min-h-[36px] rounded text-label-md font-label transition-colors duration-state-change ${
                              emailMode === 'register'
                                ? 'bg-surface-container-lowest text-on-surface border border-outline-variant'
                                : 'text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            Create Password
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEmailMode('signin');
                              setErrorMsg(null);
                            }}
                            className={`min-h-[36px] rounded text-label-md font-label transition-colors duration-state-change ${
                              emailMode === 'signin'
                                ? 'bg-surface-container-lowest text-on-surface border border-outline-variant'
                                : 'text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            Already Have One
                          </button>
                        </div>

                        {emailMode === 'register' && (
                          <label className="flex flex-col gap-gutter-xs">
                            <span className="font-label text-label-md text-on-surface">
                              Full name (optional)
                            </span>
                            <input
                              type="text"
                              value={fullName}
                              onChange={(e) => setFullName(e.target.value)}
                              autoComplete="name"
                              placeholder="Your full name"
                              className="w-full min-h-[44px] px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-body-md text-on-surface focus:border-brand-blue focus:ring-2 focus:ring-primary-container focus:outline-none"
                            />
                          </label>
                        )}

                        <label className="flex flex-col gap-gutter-xs">
                          <span className="font-label text-label-md text-on-surface">
                            Invited email address
                          </span>
                          <div className="relative flex items-center">
                            <Mail
                              size={18}
                              className="text-on-surface-variant absolute left-3 pointer-events-none"
                              aria-hidden="true"
                            />
                            <input
                              type="email"
                              required
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              autoComplete="email"
                              placeholder="name@example.com"
                              className="w-full min-h-[44px] pl-10 pr-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-body-md text-on-surface focus:border-brand-blue focus:ring-2 focus:ring-primary-container focus:outline-none"
                            />
                          </div>
                        </label>

                        <label className="flex flex-col gap-gutter-xs">
                          <span className="font-label text-label-md text-on-surface">
                            {emailMode === 'register' ? 'Create password' : 'Password'}
                          </span>
                          <div className="relative flex items-center">
                            <Lock
                              size={18}
                              className="text-on-surface-variant absolute left-3 pointer-events-none"
                              aria-hidden="true"
                            />
                            <input
                              type={showPassword ? 'text' : 'password'}
                              required
                              minLength={emailMode === 'register' ? 8 : undefined}
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              autoComplete={
                                emailMode === 'register'
                                  ? 'new-password'
                                  : 'current-password'
                              }
                              placeholder={
                                emailMode === 'register'
                                  ? 'At least 8 characters'
                                  : 'Enter your password'
                              }
                              className="w-full min-h-[44px] pl-10 pr-11 py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-body-md text-on-surface focus:border-brand-blue focus:ring-2 focus:ring-primary-container focus:outline-none"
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
                        </label>

                        {emailMode === 'register' && (
                          <label className="flex flex-col gap-gutter-xs">
                            <span className="font-label text-label-md text-on-surface">
                              Confirm password
                            </span>
                            <input
                              type={showPassword ? 'text' : 'password'}
                              required
                              minLength={8}
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              autoComplete="new-password"
                              placeholder="Re-enter your password"
                              className="w-full min-h-[44px] px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-body-md text-on-surface focus:border-brand-blue focus:ring-2 focus:ring-primary-container focus:outline-none"
                            />
                          </label>
                        )}

                        <button
                          type="submit"
                          disabled={emailSubmitting || googleLoading || activating}
                          className="w-full inline-flex items-center justify-center min-h-[44px] px-gutter-lg py-gutter-sm rounded border border-outline-variant bg-surface-container-low hover:bg-surface-container text-on-surface disabled:opacity-60 font-label text-label-lg transition-colors duration-state-change"
                        >
                          {emailSubmitting
                            ? 'Please wait...'
                            : emailMode === 'register'
                            ? 'Create Account & Verify Email'
                            : 'Sign In & Activate'}
                        </button>
                      </form>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </section>

        <footer className="text-center px-gutter-sm">
          <p className="font-body text-body-sm text-on-surface-variant">
            Already activated your account?{' '}
            <Link to="/login" className="text-primary hover:text-brand-blue-hover font-label">
              Sign in here
            </Link>
          </p>
        </footer>
      </div>
    </main>
  );
}
