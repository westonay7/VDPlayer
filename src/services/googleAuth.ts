import { initializeApp, getApps, getApp } from 'firebase/app';
import {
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
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updatePassword,
  updateProfile,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'select_account' });

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export function formatFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled in Firebase Authentication yet. Enable the Email/Password provider in the Firebase Console, or use Sign in with Google.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 8 characters long.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid email or password.';
    case 'auth/too-many-requests':
      return 'Too many requests. Please wait a moment and try again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing.';
    default:
      return err instanceof Error ? err.message : 'Authentication request failed.';
  }
}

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
      throw new Error('Could not obtain a Google verification token. Please allow popup access and try again.');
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
  await sendEmailVerification(credential.user);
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
    throw new Error('No pending account session found. Please register or sign in again.');
  }
  await sendEmailVerification(current);
};

export const checkFirebaseEmailVerified = async (): Promise<{
  verified: boolean;
  idToken?: string;
  email?: string;
  name?: string;
}> => {
  const current = firebaseAuth.currentUser;
  if (!current) {
    return { verified: false };
  }
  await reload(current);
  if (!current.emailVerified) {
    return { verified: false };
  }
  const idToken = await current.getIdToken(true);
  return {
    verified: true,
    idToken,
    email: current.email || '',
    name: current.displayName || current.email?.split('@')[0] || 'VD Player User',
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
    throw new Error('Sign in with your email and password again to change your password.');
  }
  const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
  if (!hasPasswordProvider) {
    throw new Error('Password changes apply to email/password accounts. Manage Google passwords in your Google Account.');
  }
  const cred = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, cred);
  await updatePassword(user, newPassword);
};

export const deleteFirebaseAccountWithPassword = async (
  password: string
): Promise<{ idToken?: string }> => {
  const user = firebaseAuth.currentUser;
  if (!user) return {};
  const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
  if (hasPasswordProvider && user.email) {
    const cred = EmailAuthProvider.credential(user.email, password);
    await reauthenticateWithCredential(user, cred);
  }
  const idToken = await user.getIdToken(true);
  await deleteUser(user);
  return { idToken };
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
