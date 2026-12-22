import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendPasswordResetEmail,
  signOut,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, googleProvider, isFirebaseConfigured } from '@/config/firebase';
import { initializeUserProfile, updateStudentProfile } from '@/services/studentService';
import { notifyError, notifySuccess } from '@/store/toastStore';
import {
  clearUserIdCache,
  flattenProfileRecord,
  registeredUserRef,
  resolveUserIdFromAuthUid,
} from '@/utils/firestorePaths';

const AuthContext = createContext({
  user: null,
  profile: null,
  isAdmin: false,
  loading: true,
  authError: null,
  clearAuthError: () => {},
  signInWithGoogle: async () => {},
  signInWithEmail: async () => {},
  signUpWithEmail: async () => {},
  resetPassword: async () => {},
  logout: async () => {},
  refreshProfile: async () => {},
});

function formatAuthError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in instead.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 8 characters with letters and numbers.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a moment and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact support for assistance.';
    case 'auth/operation-not-allowed':
      return 'Email/password sign-in is not enabled in Firebase Authentication yet.';
    default:
      return err?.message || 'Authentication failed. Please try again.';
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const syncProfile = useCallback(async (firebaseUser, extraInit = {}) => {
    if (!firebaseUser || !db) {
      setProfile(null);
      setIsAdmin(false);
      return null;
    }

    try {
      const tokenResult = await firebaseUser.getIdTokenResult();
      let adminFlag = Boolean(tokenResult?.claims?.admin);
      if (!adminFlag) {
        const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid)).catch(() => null);
        if (adminSnap?.exists()) adminFlag = true;
      }
      setIsAdmin(adminFlag);

      try {
        const res = await initializeUserProfile(extraInit);
        if (res?.profile) {
          setProfile(res.profile);
          return res.profile;
        }
      } catch {
        // Fallback to reading existing Firestore user document if function offline
      }

      const resolvedUserId = await resolveUserIdFromAuthUid(db, firebaseUser.uid);
      if (resolvedUserId) {
        const snap = await getDoc(registeredUserRef(db, resolvedUserId));
        if (snap.exists()) {
          const loaded = flattenProfileRecord(snap.data());
          setProfile(loaded);
          return loaded;
        }
      }
    } catch (err) {
      console.error('Failed to sync profile:', err);
    }
    return null;
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return undefined;
    }

    getRedirectResult(auth).catch((err) => {
      if (err?.code) {
        setAuthError(formatAuthError(err));
      }
    });

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setLoading(true);
      setAuthError(null);
      if (firebaseUser) {
        setUser(firebaseUser);
        await syncProfile(firebaseUser);
      } else {
        setUser(null);
        setProfile(null);
        setIsAdmin(false);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [syncProfile]);

  const ensureConfigured = () => {
    if (!isFirebaseConfigured || !auth) {
      const msg = 'Firebase is not configured. Add VITE_FIREBASE_* variables or enable the local emulator.';
      setAuthError(msg);
      notifyError('Configuration Required', msg);
      return false;
    }
    return true;
  };

  const signInWithGoogle = async () => {
    if (!ensureConfigured() || !googleProvider) return null;

    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      notifySuccess('Signed in', `Welcome, ${result.user.displayName || result.user.email}`);
      return result.user;
    } catch (err) {
      if (
        err?.code === 'auth/popup-blocked' ||
        err?.code === 'auth/operation-not-supported-in-this-environment'
      ) {
        await signInWithRedirect(auth, googleProvider);
        return null;
      }
      if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
        setAuthError('Sign-in popup was closed before completion.');
        return null;
      }
      const message = formatAuthError(err);
      setAuthError(message);
      notifyError('Authentication Failed', message);
      throw err;
    }
  };

  const signInWithEmail = async ({ email, password }) => {
    if (!ensureConfigured()) return null;

    setAuthError(null);
    try {
      const result = await signInWithEmailAndPassword(auth, email.trim(), password);
      notifySuccess('Signed in', `Welcome, ${result.user.displayName || result.user.email}`);
      return result.user;
    } catch (err) {
      const message = formatAuthError(err);
      setAuthError(message);
      notifyError('Sign-In Failed', message);
      throw err;
    }
  };

  const signUpWithEmail = async ({
    fullName,
    email,
    password,
    mobile = '',
    organization = '',
    educationQualification = '',
    experience = '',
    acceptedTerms = true,
  }) => {
    if (!ensureConfigured()) return null;

    setAuthError(null);
    try {
      const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const cleanName = fullName.trim();
      if (cleanName) {
        await updateProfile(result.user, { displayName: cleanName });
      }

      try {
        await initializeUserProfile({ fullName: cleanName });
        const res = await updateStudentProfile({
          fullName: cleanName,
          mobile,
          organization,
          educationQualification,
          experience,
          acceptedTerms: Boolean(acceptedTerms),
        });
        if (res?.profile) {
          setProfile(res.profile);
        }
      } catch {
        // If backend profile update is temporarily unreachable, onboarding completes it
      }

      notifySuccess('Account Created', `Welcome, ${cleanName || result.user.email}`);
      return result.user;
    } catch (err) {
      const message = formatAuthError(err);
      setAuthError(message);
      notifyError('Registration Failed', message);
      throw err;
    }
  };

  const resetPassword = async (email) => {
    if (!ensureConfigured()) return;

    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      notifySuccess('Reset Email Sent', 'If an account exists for that email, a reset link has been sent.');
    } catch (err) {
      const message = formatAuthError(err);
      setAuthError(message);
      notifyError('Reset Failed', message);
      throw err;
    }
  };

  const logout = async () => {
    if (!auth) return;
    await signOut(auth);
    clearUserIdCache();
    setUser(null);
    setProfile(null);
    setIsAdmin(false);
    notifySuccess('Signed out', 'You have been securely logged out.');
  };

  const refreshProfile = useCallback(async () => {
    if (auth?.currentUser) {
      await auth.currentUser.getIdToken(true);
      await syncProfile(auth.currentUser);
    }
  }, [syncProfile]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isAdmin,
        loading,
        authError,
        clearAuthError,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resetPassword,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
