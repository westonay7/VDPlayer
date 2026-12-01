import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  ActionCodeSettings,
  applyActionCode,
  browserLocalPersistence,
  checkActionCode,
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updatePassword,
  updateProfile,
  User,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

export const firebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(firebaseApp);
export const firestoreDb = getFirestore(
  firebaseApp,
  firebaseConfig.firestoreDatabaseId
);

// Explicitly persist Firebase Auth sessions across page reloads and browser restarts
setPersistence(firebaseAuth, browserLocalPersistence).catch(() => {
  // Ignore persistence errors in restricted private browsing modes
});

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'select_account' });

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export function getFirebaseErrorCode(err: unknown): string {
  return typeof err === 'object' && err !== null && 'code' in err
    ? String((err as { code?: unknown }).code)
    : '';
}

export function formatFirebaseAuthError(err: unknown): string {
  const code = getFirebaseErrorCode(err);

  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is currently disabled in your Firebase project. Enable the Email/Password provider in Firebase Console → Authentication → Sign-in method so verification emails can be sent.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in or reset your password instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/missing-email':
      return 'Please enter your email address.';
    case 'auth/weak-password':
      return 'Password is too weak. Please choose a stronger password (at least 8 characters).';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid email or password.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact support for assistance.';
    case 'auth/too-many-requests':
      return 'Too many requests. Please wait a moment before trying again.';
    case 'auth/network-request-failed':
      return 'Network error connecting to Firebase. Check your internet connection and try again.';
    case 'auth/requires-recent-login':
      return 'For security, please sign out and sign back in before completing this action.';
    case 'auth/expired-action-code':
      return 'This verification link has expired. Sign in or click Resend Verification Email to get a new link.';
    case 'auth/invalid-action-code':
      return 'This verification link has already been used or is invalid.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing.';
    case 'auth/popup-blocked':
      return 'Google sign-in popup was blocked by your browser. Please allow popups for this site.';
    default:
      return err instanceof Error ? err.message : 'Authentication request failed.';
  }
}

function buildVerificationActionCodeSettings(): ActionCodeSettings | undefined {
  if (typeof window === 'undefined' || !window.location?.origin) return undefined;
  const basePath = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
  return {
    url: `${window.location.origin}${basePath}`,
    handleCodeInApp: true,
  };
}

async function sendVerificationWithFallback(user: User): Promise<void> {
  const actionCodeSettings = buildVerificationActionCodeSettings();
  if (!actionCodeSettings) {
    await sendEmailVerification(user);
    return;
  }
  try {
    await sendEmailVerification(user, actionCodeSettings);
  } catch (err) {
    const code = getFirebaseErrorCode(err);
    if (
      code === 'auth/unauthorized-continue-uri' ||
      code === 'auth/invalid-continue-uri' ||
      code === 'auth/missing-continue-uri'
    ) {
      await sendEmailVerification(user);
      return;
    }
    throw err;
  }
}

export const verifyEmailWithOobCode = async (
  oobCode: string
): Promise<{ ok: boolean; email?: string; error?: string }> => {
  try {
    let email = '';
    try {
      const info = await checkActionCode(firebaseAuth, oobCode);
      email = info.data.email || '';
    } catch {
      // Proceed to applyActionCode which reports definitive error if invalid
    }
    await applyActionCode(firebaseAuth, oobCode);
    if (firebaseAuth.currentUser) {
      try {
        await reload(firebaseAuth.currentUser);
        if (firebaseAuth.currentUser.emailVerified) {
          await firebaseAuth.currentUser.getIdToken(true);
        }
        if (!email && firebaseAuth.currentUser.email) {
          email = firebaseAuth.currentUser.email;
        }
      } catch {
        // Ignore reload failures across tabs
      }
    }
    return { ok: true, email };
  } catch (err) {
    return { ok: false, error: formatFirebaseAuthError(err) };
  }
};

export const waitForInitialFirebaseUser = (): Promise<User | null> => {
  return new Promise((resolve) => {
    let settled = false;
    const unsubscribe = onAuthStateChanged(
      firebaseAuth,
      (user) => {
        if (!settled) {
          settled = true;
          unsubscribe();
          resolve(user);
        }
      },
      () => {
        if (!settled) {
          settled = true;
          unsubscribe();
          resolve(firebaseAuth.currentUser);
        }
      }
    );
  });
};

export const subscribeFirebaseAuthState = (
  callback: (user: User | null) => void
) => {
  return onAuthStateChanged(firebaseAuth, callback);
};

export const initGoogleAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(firebaseAuth, (user: User | null) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
};

export const authenticateWithGooglePopup = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(firebaseAuth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Could not obtain a Google verification token. Please allow popup access and try again.'
      );
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const registerWithEmailAndSendVerification = async (
  name: string,
  email: string,
  password: string
): Promise<{ user: User }> => {
  const credential = await createUserWithEmailAndPassword(
    firebaseAuth,
    email.trim(),
    password
  );
  if (name.trim()) {
    await updateProfile(credential.user, { displayName: name.trim() });
  }
  await sendVerificationWithFallback(credential.user);
  return { user: credential.user };
};

export const signInWithFirebaseEmail = async (
  email: string,
  password: string
): Promise<{ user: User; emailVerified: boolean; idToken?: string }> => {
  const credential = await signInWithEmailAndPassword(
    firebaseAuth,
    email.trim(),
    password
  );
  await reload(credential.user);
  if (!credential.user.emailVerified) {
    return { user: credential.user, emailVerified: false };
  }
  const idToken = await credential.user.getIdToken(true);
  return { user: credential.user, emailVerified: true, idToken };
};

export const resendFirebaseVerificationEmail = async (): Promise<void> => {
  const current = firebaseAuth.currentUser;
  if (!current) {
    throw new Error(
      'No pending account session found. Please register or sign in again.'
    );
  }
  await reload(current);
  if (current.emailVerified) {
    return;
  }
  await sendVerificationWithFallback(current);
};

export const checkFirebaseEmailVerified = async (): Promise<{
  verified: boolean;
  idToken?: string;
  email?: string;
  name?: string;
}> => {
  const current = firebaseAuth.currentUser;
  if (!current) {
    throw new Error(
      'Your authentication session expired. Please sign in with your email and password again.'
    );
  }
  await reload(current);
  if (!current.emailVerified) {
    return { verified: false };
  }
  let idToken = await current.getIdToken(true);
  const tokenResult = await current.getIdTokenResult(false);
  if (tokenResult.claims?.email_verified !== true) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    idToken = await current.getIdToken(true);
  }
  return {
    verified: true,
    idToken,
    email: current.email || '',
    name:
      current.displayName ||
      current.email?.split('@')[0] ||
      'VD Player User',
  };
};

export const sendFirebasePasswordReset = async (email: string): Promise<void> => {
  await sendPasswordResetEmail(firebaseAuth, email.trim());
};

export const changeFirebasePassword = async (
  currentPassword: string,
  newPassword: string
): Promise<void> => {
  const user = firebaseAuth.currentUser;
  if (!user || !user.email) {
    throw new Error(
      'Sign in with your email and password again to change your password.'
    );
  }
  const hasPasswordProvider = user.providerData.some(
    (p) => p.providerId === 'password'
  );
  if (!hasPasswordProvider) {
    throw new Error(
      'Password changes apply to email/password accounts. Manage Google passwords in your Google Account.'
    );
  }
  const cred = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, cred);
  await updatePassword(user, newPassword);
};

export const deleteFirebaseAccountWithPassword = async (
  password: string,
  onBeforeDelete?: (uid: string) => Promise<void>
): Promise<{ idToken?: string }> => {
  const user = firebaseAuth.currentUser;
  if (!user) return {};
  const hasPasswordProvider = user.providerData.some(
    (p) => p.providerId === 'password'
  );
  if (hasPasswordProvider && user.email) {
    const cred = EmailAuthProvider.credential(user.email, password);
    await reauthenticateWithCredential(user, cred);
  }
  const idToken = await user.getIdToken(true);
  if (onBeforeDelete) {
    await onBeforeDelete(user.uid);
  }
  await deleteUser(user);
  return { idToken };
};

export const updateFirebaseDisplayName = async (name: string): Promise<void> => {
  const user = firebaseAuth.currentUser;
  if (!user) return;
  await updateProfile(user, { displayName: name.trim() });
};

export const getCachedGoogleAccessToken = (): string | null => cachedAccessToken;

export const clearGoogleSession = async (): Promise<void> => {
  cachedAccessToken = null;
  try {
    await firebaseSignOut(firebaseAuth);
  } catch {
    // ignore cleanup errors
  }
};
