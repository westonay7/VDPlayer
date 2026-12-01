import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { AccountDeviceSummary, VideoItem } from '../types/vdplayer';
import { isAudioMedia } from '../utils/formatters';
import { createAudioFallbackCover, createFallbackThumbnail } from '../utils/mediaEngine';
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

function sanitizeFirestoreId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (cleaned.length >= 4 && VALID_ID_REGEX.test(cleaned)) return cleaned;
  return `${fallbackPrefix}_${cleaned || 'entry'}`.slice(0, 120);
}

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

const firestoreSyncQueues = new Map<string, Promise<unknown>>();

function enqueueFirestoreSync<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = firestoreSyncQueues.get(key) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(task);
  const tracked = next.finally(() => {
    if (firestoreSyncQueues.get(key) === tracked) {
      firestoreSyncQueues.delete(key);
    }
  });
  firestoreSyncQueues.set(key, tracked);
  return next;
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

async function runIdempotentDocWrite(input: {
  ref: ReturnType<typeof doc>;
  path: string;
  existsInitially: boolean;
  createPayload: () => Record<string, unknown>;
  updatePayload: () => Record<string, unknown>;
}): Promise<void> {
  if (!input.existsInitially) {
    await ensureVerifiedFirestoreToken(false);
    try {
      await setDoc(input.ref, input.createPayload());
      return;
    } catch (error) {
      if (isPermissionDeniedError(error)) {
        await ensureVerifiedFirestoreToken(true);
        try {
          const latestSnap = await getDoc(input.ref);
          if (latestSnap.exists()) {
            await updateDoc(input.ref, input.updatePayload());
          } else {
            await setDoc(input.ref, input.createPayload());
          }
          return;
        } catch (retryError) {
          handleFirestoreError(
            retryError,
            input.existsInitially ? OperationType.UPDATE : OperationType.CREATE,
            input.path
          );
        }
      }
      handleFirestoreError(error, OperationType.CREATE, input.path);
    }
  } else {
    await runFirestoreWriteWithTokenRetry(
      () => updateDoc(input.ref, input.updatePayload()),
      OperationType.UPDATE,
      input.path
    );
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

  return enqueueFirestoreSync(`user:${input.uid}`, async () => {
    const activeUser = firebaseAuth.currentUser;
    if (!activeUser || activeUser.uid !== input.uid || !activeUser.emailVerified) {
      return null;
    }

    await ensureVerifiedFirestoreToken(false);

    const sanitized = sanitizeProfileFields({
      ...input,
      email: activeUser.email || input.email,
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
  });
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

const ALLOWED_CLOUD_SOURCE_TYPES = new Set(['device-handle', 'device-opfs', 'local', 'sample']);

export async function syncDeviceCatalogToFirestore(input: {
  uid: string;
  deviceId: string;
  deviceName: string;
  platform: string;
  isCreationDevice: boolean;
  videos: VideoItem[];
}): Promise<void> {
  const current = firebaseAuth.currentUser;
  if (!current || current.uid !== input.uid || !current.emailVerified) return;
  if (!VALID_ID_REGEX.test(current.uid) || current.uid.length > 128) return;

  const uid = current.uid;
  const deviceId = sanitizeFirestoreId(input.deviceId, 'dev');

  return enqueueFirestoreSync(`device:${uid}:${deviceId}`, async () => {
    const activeUser = firebaseAuth.currentUser;
    if (!activeUser || activeUser.uid !== uid || !activeUser.emailVerified) return;

    await ensureVerifiedFirestoreToken(false);

    // Guarantee parent /users/{uid} document exists so Master Gate exists() checks succeed
    const userPath = `users/${uid}`;
    const userRef = doc(firestoreDb, 'users', uid);
    let userSnap;
    try {
      userSnap = await getDoc(userRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, userPath);
    }
    if (!userSnap.exists()) {
      if (!activeUser.email) return;
      await upsertVerifiedUserProfileToFirestore({
        uid,
        name:
          activeUser.displayName ||
          activeUser.email.split('@')[0] ||
          'VD Player User',
        email: activeUser.email,
        plan: 'free',
      });
    }

    const deviceName = (input.deviceName.trim() || 'This Device').slice(0, 120);
    const platform = (input.platform.trim() || 'Web').slice(0, 64);

    // Sync only genuine videos owned by this device (never remote-device shadows or streams)
    const localDeviceVideos = input.videos
      .filter(
        (v) =>
          ALLOWED_CLOUD_SOURCE_TYPES.has(v.sourceType) &&
          (!v.deviceId || v.deviceId === input.deviceId)
      )
      .slice(0, 80);

    const devicePath = `users/${uid}/devices/${deviceId}`;
    const deviceRef = doc(firestoreDb, 'users', uid, 'devices', deviceId);

    let deviceSnap;
    try {
      deviceSnap = await getDoc(deviceRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, devicePath);
    }

    const existingDevice = deviceSnap.exists()
      ? (deviceSnap.data() as Record<string, unknown>)
      : null;

    await runIdempotentDocWrite({
      ref: deviceRef,
      path: devicePath,
      existsInitially: deviceSnap.exists(),
      createPayload: () => ({
        deviceId,
        uid,
        deviceName,
        platform,
        isCreationDevice: Boolean(input.isCreationDevice),
        videoCount: localDeviceVideos.length,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastScannedAt: serverTimestamp(),
      }),
      updatePayload: () => ({
        deviceName,
        platform,
        isCreationDevice: Boolean(input.isCreationDevice || existingDevice?.isCreationDevice),
        videoCount: localDeviceVideos.length,
        updatedAt: serverTimestamp(),
        lastScannedAt: serverTimestamp(),
      }),
    });

    for (const v of localDeviceVideos) {
      const videoId = sanitizeFirestoreId(v.id, 'vid');
      const videoPath = `users/${uid}/devices/${deviceId}/videos/${videoId}`;
      const videoRef = doc(firestoreDb, 'users', uid, 'devices', deviceId, 'videos', videoId);
      const sourceType = ALLOWED_CLOUD_SOURCE_TYPES.has(v.sourceType) ? v.sourceType : 'local';

      let existingSnap;
      try {
        existingSnap = await getDoc(videoRef);
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, videoPath);
      }

      const safeSizeBytes = Number.isFinite(v.sizeBytes) ? Math.max(0, Math.round(v.sizeBytes)) : 0;
      const safeDuration = Number.isFinite(v.duration) ? Math.max(0, v.duration) : 0;
      const safeWidth = Number.isFinite(v.width) ? Math.max(0, Math.round(v.width)) : 0;
      const safeHeight = Number.isFinite(v.height) ? Math.max(0, Math.round(v.height)) : 0;
      const safeModifiedAt = Number.isFinite(v.modifiedAt)
        ? Math.max(0, Math.round(v.modifiedAt))
        : Date.now();

      const buildCommonFields = (): Record<string, unknown> => {
        const fields: Record<string, unknown> = {
          deviceName,
          title: (v.title.trim() || v.fileName || 'Untitled Video').slice(0, 180),
          fileName: (v.fileName.trim() || 'video.mp4').slice(0, 200),
          extension: (v.extension.trim() || 'MP4').slice(0, 16),
          mimeType: (v.mimeType.trim() || 'video/mp4').slice(0, 100),
          sizeBytes: safeSizeBytes,
          duration: safeDuration,
          width: safeWidth,
          height: safeHeight,
          folderName: (v.folderName.trim() || 'Device Videos').slice(0, 120),
          sourceType,
          modifiedAt: safeModifiedAt,
          updatedAt: serverTimestamp(),
        };
        if (v.relativeKey && v.relativeKey.trim()) {
          fields.relativeKey = v.relativeKey.trim().slice(0, 320);
        }
        return fields;
      };

      await runIdempotentDocWrite({
        ref: videoRef,
        path: videoPath,
        existsInitially: existingSnap.exists(),
        createPayload: () => ({
          videoId,
          uid,
          deviceId,
          ...buildCommonFields(),
          createdAt: serverTimestamp(),
        }),
        updatePayload: () => buildCommonFields(),
      });
    }
  });
}

export async function fetchAccountDevicesAndVideosFromFirestore(
  uid: string,
  currentDeviceId: string
): Promise<{
  devices: AccountDeviceSummary[];
  remoteVideos: VideoItem[];
}> {
  const current = firebaseAuth.currentUser;
  if (!current || current.uid !== uid || !current.emailVerified) {
    return { devices: [], remoteVideos: [] };
  }

  await ensureVerifiedFirestoreToken(false);

  const devicesPath = `users/${uid}/devices`;
  let deviceDocs;
  try {
    deviceDocs = await getDocs(
      query(collection(firestoreDb, 'users', uid, 'devices'), where('uid', '==', uid))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, devicesPath);
  }

  const devices: AccountDeviceSummary[] = [];
  const remoteVideos: VideoItem[] = [];

  for (const dSnap of deviceDocs.docs) {
    const data = dSnap.data() as Record<string, unknown>;
    const deviceId = String(data.deviceId || dSnap.id);
    const deviceName = String(data.deviceName || 'Registered Device');
    const platform = String(data.platform || 'Unknown');
    const isCreationDevice = Boolean(data.isCreationDevice);
    const videoCount = typeof data.videoCount === 'number' ? data.videoCount : 0;
    const lastScannedAt = toEpochMs(data.lastScannedAt, toEpochMs(data.updatedAt, Date.now()));

    devices.push({
      deviceId,
      deviceName,
      platform,
      isCreationDevice,
      videoCount,
      lastScannedAt,
      isCurrentDevice: deviceId === currentDeviceId,
    });

    if (deviceId === currentDeviceId) {
      continue;
    }

    const videosPath = `users/${uid}/devices/${deviceId}/videos`;
    let videoDocs;
    try {
      videoDocs = await getDocs(
        query(
          collection(firestoreDb, 'users', uid, 'devices', deviceId, 'videos'),
          where('uid', '==', uid)
        )
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, videosPath);
    }

    for (const vSnap of videoDocs.docs) {
      const vData = vSnap.data() as Record<string, unknown>;
      const title = String(vData.title || vData.fileName || 'Device Video');
      const fileName = String(vData.fileName || `${title}.mp4`);
      const extension = String(vData.extension || 'MP4');
      const mimeType = String(vData.mimeType || 'video/mp4');
      const folderName = String(vData.folderName || deviceName);
      const modifiedAt = typeof vData.modifiedAt === 'number' ? vData.modifiedAt : Date.now();
      const isAudio = isAudioMedia({ extension, mimeType, fileName });
      remoteVideos.push({
        id: `remote-${deviceId}-${String(vData.videoId || vSnap.id)}`,
        title,
        fileName,
        extension,
        mimeType,
        sizeBytes: typeof vData.sizeBytes === 'number' ? vData.sizeBytes : 0,
        duration: typeof vData.duration === 'number' ? vData.duration : 0,
        width: isAudio ? 0 : typeof vData.width === 'number' ? vData.width : 1280,
        height: isAudio ? 0 : typeof vData.height === 'number' ? vData.height : 720,
        folderId: `folder-device-${deviceId}`,
        folderName: `${deviceName} · ${folderName}`,
        thumbnailDataUrl: isAudio
          ? createAudioFallbackCover(title)
          : createFallbackThumbnail(title),
        createdAt: toEpochMs(vData.createdAt, modifiedAt),
        modifiedAt,
        playbackPosition: 0,
        playCount: 0,
        isFavorite: false,
        sourceType: 'remote-device',
        relativeKey: typeof vData.relativeKey === 'string' ? vData.relativeKey : undefined,
        deviceId,
        deviceName,
        mediaType: isAudio ? 'audio' : 'video',
      });
    }
  }

  devices.sort((a, b) => Number(b.isCurrentDevice) - Number(a.isCurrentDevice) || b.lastScannedAt - a.lastScannedAt);
  return { devices, remoteVideos };
}

export async function deleteFirestoreUserProfile(uid: string): Promise<void> {
  const current = firebaseAuth.currentUser;
  if (!current || current.uid !== uid) return;

  // Delete child subcollections first when verified so Master Gate and delete rules stay satisfied
  if (current.emailVerified) {
    const devicesPath = `users/${uid}/devices`;
    try {
      const deviceSnaps = await getDocs(
        query(collection(firestoreDb, 'users', uid, 'devices'), where('uid', '==', uid))
      );
      for (const dSnap of deviceSnaps.docs) {
        const videoSnaps = await getDocs(
          query(
            collection(firestoreDb, 'users', uid, 'devices', dSnap.id, 'videos'),
            where('uid', '==', uid)
          )
        );
        for (const vSnap of videoSnaps.docs) {
          await deleteDoc(vSnap.ref);
        }
        await deleteDoc(dSnap.ref);
      }
    } catch (error) {
      if (!isPermissionDeniedError(error)) {
        handleFirestoreError(error, OperationType.DELETE, devicesPath);
      }
    }
  }

  const path = `users/${uid}`;
  try {
    await deleteDoc(doc(firestoreDb, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
