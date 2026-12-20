import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, testConnection } from '../firebase/config';
import { logoutUser } from '../services/authService';
import { ensureAuthorizedProfile } from '../services/firestoreService';
import type { UserProfile } from '../types';

export type AccessDeniedReason =
  | 'unverified'
  | 'not_invited'
  | 'pending_invite'
  | 'deactivated'
  | null;

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  accessDeniedReason: AccessDeniedReason;
  authError: string | null;
  isAdmin: boolean;
  isVolunteer: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [accessDeniedReason, setAccessDeniedReason] = useState<AccessDeniedReason>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadProfileForUser = useCallback(async (firebaseUser: User | null) => {
    setAuthError(null);
    if (!firebaseUser) {
      setProfile(null);
      setAccessDeniedReason(null);
      return;
    }

    if (!firebaseUser.email) {
      setProfile(null);
      setAccessDeniedReason('unverified');
      return;
    }

    try {
      const result = await ensureAuthorizedProfile({
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        displayName: firebaseUser.displayName || '',
        emailVerified: firebaseUser.emailVerified,
      });

      setProfile(result.profile);
      setAccessDeniedReason(result.reason ?? null);
    } catch (error) {
      console.error('Failed to load user profile:', error);
      setProfile(null);
      setAccessDeniedReason(null);
      setAuthError('Unable to verify your workspace access right now. Please try again.');
    }
  }, []);

  useEffect(() => {
    void testConnection();

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      void loadProfileForUser(firebaseUser).finally(() => {
        setAuthReady(true);
      });
    });

    return () => unsubscribe();
  }, [loadProfileForUser]);

  const refreshProfile = useCallback(async () => {
    await loadProfileForUser(auth.currentUser);
  }, [loadProfileForUser]);

  const handleSignOut = useCallback(async () => {
    await logoutUser();
    setUser(null);
    setProfile(null);
    setAccessDeniedReason(null);
    setAuthError(null);
  }, []);

  const value: AuthContextValue = {
    user,
    profile,
    authReady,
    accessDeniedReason,
    authError,
    isAdmin: Boolean(profile && profile.role === 'admin' && profile.active),
    isVolunteer: Boolean(profile && profile.role === 'volunteer' && profile.active),
    refreshProfile,
    signOut: handleSignOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}
