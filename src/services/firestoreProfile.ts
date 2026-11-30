import {
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { firebaseAuth, firestoreDb } from './googleAuth';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: firebaseAuth.currentUser?.uid,
      email: firebaseAuth.currentUser?.email,
      emailVerified: firebaseAuth.currentUser?.emailVerified,
      isAnonymous: firebaseAuth.currentUser?.isAnonymous,
      tenantId: firebaseAuth.currentUser?.tenantId,
      providerInfo:
        firebaseAuth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Mandatory startup connectivity check
async function testConnection() {
  try {
    await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export interface FirestoreUserProfileRecord {
  uid: string;
  name: string;
  email: string;
  emailVerified: boolean;
  plan: 'free' | 'pro';
  activeSubscriptionSku?: string;
  createdAt: number;
  updatedAt: number;
  lastSyncedAt: number | null;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function sanitizeProfileFields(input: {
  uid: string;
  name: string;
  email: string;
  plan: 'free' | 'pro';
  activeSubscriptionSku?: string;
}) {
  const uid = input.uid.trim();
  if (!uid || uid.length > 128 || !VALID_ID_REGEX.test(uid)) {
    throw new Error('Invalid Firebase UID for Firestore user profile.');
  }
  const email = input.email.trim().toLowerCase();
  if (email.length < 3 || email.length > 160) {
    throw new Error('Invalid email length for Firestore user profile.');
  }
  const rawName = input.name.trim() || email.split('@')[0] || 'VD Player User';
  const paddedName = rawName.length < 2 ? `${rawName} User` : rawName;
  const name = paddedName.slice(0, 80);
  const plan: 'free' | 'pro' = input.plan === 'pro' ? 'pro' : 'free';
  const sku = input.activeSubscriptionSku
    ? input.activeSubscriptionSku.trim().slice(0, 100)
    : undefined;

  return { uid, name, email, plan, sku };
}

function toEpochMs(value: unknown, fallback: number): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return fallback;
}

function isPermissionDeniedError(error: unknown): boolean {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = String((error as { code?: unknown }).code);
    if (code === 'permission-denied' || code.includes('permission-denied')) return true;
  }
  const msg = error instanceof Error ? error.message : String(error);
  return msg.toLowerCase().includes('missing or insufficient permissions');
}

async function ensureVerifiedFirestoreToken(forceRefresh = false): Promise<void> {
  const current = firebaseAuth.currentUser;
  if (!current) return;
  try {
    if (forceRefresh) {
      await current.getIdToken(true);
      await new Promise((resolve) => setTimeout(resolve, 250));
      return;
    }
    const tokenResult = await current.getIdTokenResult(false);
    if (tokenResult.claims?.email_verified !== true) {
      await current.getIdToken(true);
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  } catch {
    // Allow Firestore call to execute and surface structured error if token refresh fails
  }
}

async function runFirestoreWriteWithTokenRetry(
  writeFn: () => Promise<void>,
  operationType: OperationType,
  path: string
): Promise<void> {
  await ensureVerifiedFirestoreToken(false);
  try {
    await writeFn();
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      await ensureVerifiedFirestoreToken(true);
      try {
        await writeFn();
        return;
      } catch (retryError) {
        handleFirestoreError(retryError, operationType, path);
      }
    }
    handleFirestoreError(error, operationType, path);
  }
}

export async function upsertVerifiedUserProfileToFirestore(input: {
  uid: string;
  name: string;
  email: string;
  plan: 'free' | 'pro';
  activeSubscriptionSku?: string;
}): Promise<FirestoreUserProfileRecord | null> {
  const current = firebaseAuth.currentUser;
  if (!current || current.uid !== input.uid || !current.emailVerified) {
    return null;
  }

  await ensureVerifiedFirestoreToken(false);

  const sanitized = sanitizeProfileFields({
    ...input,
    email: current.email || input.email,
  });

  const path = `users/${sanitized.uid}`;
  const ref = doc(firestoreDb, 'users', sanitized.uid);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const now = Date.now();

  if (!snap.exists()) {
    const createPayload: Record<string, unknown> = {
      uid: sanitized.uid,
      name: sanitized.name,
      email: sanitized.email,
      emailVerified: true,
      plan: sanitized.plan,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (sanitized.sku) {
      createPayload.activeSubscriptionSku = sanitized.sku;
    }
    await runFirestoreWriteWithTokenRetry(
      () => setDoc(ref, createPayload),
      OperationType.CREATE,
      path
    );
    return {
      uid: sanitized.uid,
      name: sanitized.name,
      email: sanitized.email,
      emailVerified: true,
      plan: sanitized.plan,
      activeSubscriptionSku: sanitized.sku,
      createdAt: now,
      updatedAt: now,
      lastSyncedAt: null,
    };
  }

  const existingData = snap.data() as Record<string, unknown>;
  const resolvedName =
    typeof existingData.name === 'string' && existingData.name.trim().length >= 2
      ? existingData.name.trim().slice(0, 80)
      : sanitized.name;
  const resolvedPlan: 'free' | 'pro' =
    sanitized.plan === 'pro' || existingData.plan === 'pro' ? 'pro' : 'free';
  const resolvedSku =
    sanitized.sku ||
    (typeof existingData.activeSubscriptionSku === 'string'
      ? existingData.activeSubscriptionSku.slice(0, 100)
      : undefined);

  const updatePayload: Record<string, unknown> = {
    name: resolvedName,
    email: sanitized.email,
    emailVerified: true,
    plan: resolvedPlan,
    updatedAt: serverTimestamp(),
  };
  if (resolvedSku) {
    updatePayload.activeSubscriptionSku = resolvedSku;
  }

  await runFirestoreWriteWithTokenRetry(
    () => updateDoc(ref, updatePayload),
    OperationType.UPDATE,
    path
  );

  return {
    uid: sanitized.uid,
    name: resolvedName,
    email: sanitized.email,
    emailVerified: true,
    plan: resolvedPlan,
    activeSubscriptionSku: resolvedSku,
    createdAt: toEpochMs(existingData.createdAt, now),
    updatedAt: now,
    lastSyncedAt: existingData.lastSyncedAt ? toEpochMs(existingData.lastSyncedAt, now) : null,
  };
}

export async function updateFirestoreProfileName(uid: string, name: string): Promise<void> {
  const current = firebaseAuth.currentUser;
  if (!current || current.uid !== uid || !current.emailVerified) return;
  const cleanName = name.trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new Error('Display name must be at least 2 characters.');
  }
  const path = `users/${uid}`;
  await runFirestoreWriteWithTokenRetry(
    () =>
      updateDoc(doc(firestoreDb, 'users', uid), {
        name: cleanName,
        updatedAt: serverTimestamp(),
      }),
    OperationType.UPDATE,
    path
  );
}

export async function updateFirestoreProfilePlan(
  uid: string,
  plan: 'free' | 'pro',
  activeSubscriptionSku?: string
): Promise<void> {
  const current = firebaseAuth.currentUser;
  if (!current || current.uid !== uid || !current.emailVerified) return;
  const path = `users/${uid}`;
  const payload: Record<string, unknown> = {
    plan,
    updatedAt: serverTimestamp(),
  };
  if (activeSubscriptionSku) {
    payload.activeSubscriptionSku = activeSubscriptionSku.trim().slice(0, 100);
  }
  await runFirestoreWriteWithTokenRetry(
    () => updateDoc(doc(firestoreDb, 'users', uid), payload),
    OperationType.UPDATE,
    path
  );
}

export async function updateFirestoreLastSynced(uid: string): Promise<void> {
  const current = firebaseAuth.currentUser;
  if (!current || current.uid !== uid || !current.emailVerified) return;
  const path = `users/${uid}`;
  await runFirestoreWriteWithTokenRetry(
    () =>
      updateDoc(doc(firestoreDb, 'users', uid), {
        lastSyncedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    OperationType.UPDATE,
    path
  );
}

export async function deleteFirestoreUserProfile(uid: string): Promise<void> {
  const current = firebaseAuth.currentUser;
  if (!current || current.uid !== uid) return;
  const path = `users/${uid}`;
  try {
    await deleteDoc(doc(firestoreDb, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
