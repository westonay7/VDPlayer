// Real Google Cast Web Sender SDK (CAF v3) integration.
// Never fabricates devices or simulates sessions; delegates discovery and playback
// strictly to Chrome's Cast extension / Google Cast Framework when available.

export const DEFAULT_CAST_RECEIVER_APP_ID = 'CC1AD845';

export type CastConnectionState =
  | 'NO_DEVICES_AVAILABLE'
  | 'NOT_CONNECTED'
  | 'CONNECTING'
  | 'CONNECTED';

export interface CastSnapshot {
  sdkLoaded: boolean;
  sdkAvailable: boolean;
  receiverAppId: string;
  castState: CastConnectionState;
  isConnected: boolean;
  deviceName: string | null;
  isMediaLoaded: boolean;
  mediaTitle: string | null;
  isPaused: boolean;
  currentTime: number;
  duration: number;
  volumeLevel: number;
  isMuted: boolean;
  errorMessage: string | null;
}

interface CastFrameworkNamespace {
  CastContext: {
    getInstance: () => {
      setOptions: (options: { receiverApplicationId: string; autoJoinPolicy: string }) => void;
      getCastState: () => CastConnectionState;
      getCurrentSession: () => CastSessionInstance | null;
      requestSession: () => Promise<void>;
      endCurrentSession: (stopCasting: boolean) => void;
      addEventListener: (type: string, handler: () => void) => void;
      removeEventListener: (type: string, handler: () => void) => void;
    };
  };
  CastContextEventType: {
    CAST_STATE_CHANGED: string;
    SESSION_STATE_CHANGED: string;
  };
  RemotePlayer: new () => RemotePlayerInstance;
  RemotePlayerController: new (player: RemotePlayerInstance) => RemotePlayerControllerInstance;
  RemotePlayerEventType: {
    ANY_CHANGE: string;
    IS_CONNECTED_CHANGED: string;
    IS_PAUSED_CHANGED: string;
    CURRENT_TIME_CHANGED: string;
    DURATION_CHANGED: string;
    VOLUME_LEVEL_CHANGED: string;
    IS_MUTED_CHANGED: string;
  };
}

interface CastSessionInstance {
  getCastDevice: () => { friendlyName?: string } | null;
  getMediaSession: () => {
    media?: { metadata?: { title?: string } };
  } | null;
  loadMedia: (request: unknown) => Promise<void>;
}

interface RemotePlayerInstance {
  isConnected: boolean;
  isMediaLoaded: boolean;
  isPaused: boolean;
  currentTime: number;
  duration: number;
  volumeLevel: number;
  isMuted: boolean;
  title?: string;
}

interface RemotePlayerControllerInstance {
  playOrPause: () => void;
  seek: () => void;
  setVolumeLevel: () => void;
  muteOrUnmute: () => void;
  stop: () => void;
  addEventListener: (type: string, handler: () => void) => void;
  removeEventListener: (type: string, handler: () => void) => void;
}

interface ChromeCastNamespace {
  AutoJoinPolicy: { ORIGIN_SCOPED: string };
  Image: new (url: string) => unknown;
  media: {
    DEFAULT_MEDIA_RECEIVER_APP_ID: string;
    MediaInfo: new (contentId: string, contentType: string) => {
      streamType: string;
      metadata: unknown;
    };
    StreamType: { BUFFERED: string; LIVE: string };
    GenericMediaMetadata: new () => {
      title?: string;
      subtitle?: string;
      images?: unknown[];
    };
    LoadRequest: new (mediaInfo: unknown) => {
      currentTime: number;
      autoplay: boolean;
    };
  };
}

declare global {
  interface Window {
    __onGCastApiAvailable?: (isAvailable: boolean) => void;
    cast?: { framework?: CastFrameworkNamespace };
    chrome?: { cast?: ChromeCastNamespace };
  }
}

const CAST_SENDER_SCRIPT_SRC =
  'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';

let sdkInitPromise: Promise<{ available: boolean; reason?: string }> | null = null;
let initializedAppId: string | null = null;
let remotePlayer: RemotePlayerInstance | null = null;
let remoteController: RemotePlayerControllerInstance | null = null;
let sdkAvailableFlag = false;
let sdkLoadedFlag = false;
let lastErrorMessage: string | null = null;
const listeners = new Set<() => void>();
let boundListeners = false;

export function getConfiguredCastReceiverAppId(customId?: string): string {
  const fromPrefs = customId?.trim();
  if (fromPrefs) return fromPrefs;
  const fromEnv = (import.meta.env?.VITE_CAST_RECEIVER_APP_ID as string | undefined)?.trim();
  return fromEnv || DEFAULT_CAST_RECEIVER_APP_ID;
}

function notifySubscribers() {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore subscriber failure
    }
  });
}

function bindFrameworkListeners() {
  const fw = window.cast?.framework;
  if (!fw || boundListeners) return;

  boundListeners = true;
  const ctx = fw.CastContext.getInstance();
  ctx.addEventListener(fw.CastContextEventType.CAST_STATE_CHANGED, notifySubscribers);
  ctx.addEventListener(fw.CastContextEventType.SESSION_STATE_CHANGED, notifySubscribers);

  remotePlayer = new fw.RemotePlayer();
  remoteController = new fw.RemotePlayerController(remotePlayer);
  remoteController.addEventListener(fw.RemotePlayerEventType.ANY_CHANGE, notifySubscribers);
}

function applyCastOptions(receiverAppId: string) {
  const fw = window.cast?.framework;
  const cc = window.chrome?.cast;
  if (!fw || !cc) return false;

  const ctx = fw.CastContext.getInstance();
  if (initializedAppId !== receiverAppId) {
    ctx.setOptions({
      receiverApplicationId: receiverAppId,
      autoJoinPolicy: cc.AutoJoinPolicy.ORIGIN_SCOPED,
    });
    initializedAppId = receiverAppId;
  }
  bindFrameworkListeners();
  return true;
}

export async function initGoogleCastSdk(
  customReceiverId?: string
): Promise<{ available: boolean; reason?: string }> {
  const receiverAppId = getConfiguredCastReceiverAppId(customReceiverId);

  if (typeof window === 'undefined') {
    return { available: false, reason: 'Cast requires a browser context.' };
  }

  if (window.cast?.framework && window.chrome?.cast) {
    sdkLoadedFlag = true;
    sdkAvailableFlag = true;
    lastErrorMessage = null;
    applyCastOptions(receiverAppId);
    notifySubscribers();
    return { available: true };
  }

  if (sdkInitPromise) {
    const res = await sdkInitPromise;
    if (res.available) {
      applyCastOptions(receiverAppId);
    }
    return res;
  }

  sdkInitPromise = new Promise((resolve) => {
    let settled = false;
    const finish = (available: boolean, reason?: string) => {
      if (settled) return;
      settled = true;
      sdkLoadedFlag = true;
      sdkAvailableFlag = available;
      lastErrorMessage = reason || null;
      if (available) {
        applyCastOptions(receiverAppId);
      }
      notifySubscribers();
      resolve({ available, reason });
    };

    const timeout = window.setTimeout(() => {
      finish(
        false,
        'Google Cast framework did not initialize (requires Google Chrome with Cast support and network access to gstatic.com).'
      );
    }, 5000);

    window.__onGCastApiAvailable = (isAvailable: boolean) => {
      window.clearTimeout(timeout);
      if (isAvailable && window.cast?.framework && window.chrome?.cast) {
        finish(true);
      } else {
        finish(
          false,
          'Google Cast sender API reported unavailable in this browser.'
        );
      }
    };

    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${CAST_SENDER_SCRIPT_SRC}"]`
    );
    if (!existing) {
      const script = document.createElement('script');
      script.src = CAST_SENDER_SCRIPT_SRC;
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeout);
        finish(
          false,
          'Unable to load Google Cast Sender SDK script (blocked or offline).'
        );
      };
      document.head.appendChild(script);
    }
  });

  return sdkInitPromise;
}

export function getCastSnapshot(customReceiverId?: string): CastSnapshot {
  const receiverAppId = getConfiguredCastReceiverAppId(customReceiverId);
  const fw = typeof window !== 'undefined' ? window.cast?.framework : undefined;
  if (!fw || !sdkAvailableFlag) {
    return {
      sdkLoaded: sdkLoadedFlag,
      sdkAvailable: false,
      receiverAppId,
      castState: 'NO_DEVICES_AVAILABLE',
      isConnected: false,
      deviceName: null,
      isMediaLoaded: false,
      mediaTitle: null,
      isPaused: true,
      currentTime: 0,
      duration: 0,
      volumeLevel: 1,
      isMuted: false,
      errorMessage: lastErrorMessage,
    };
  }

  const ctx = fw.CastContext.getInstance();
  const session = ctx.getCurrentSession();
  const castState = ctx.getCastState();
  const isConnected = Boolean(session) && castState === 'CONNECTED';
  const deviceName = session?.getCastDevice()?.friendlyName || null;
  const mediaSession = session?.getMediaSession();

  return {
    sdkLoaded: sdkLoadedFlag,
    sdkAvailable: true,
    receiverAppId,
    castState,
    isConnected,
    deviceName,
    isMediaLoaded: Boolean(remotePlayer?.isMediaLoaded || mediaSession),
    mediaTitle:
      remotePlayer?.title || mediaSession?.media?.metadata?.title || null,
    isPaused: remotePlayer ? Boolean(remotePlayer.isPaused) : true,
    currentTime: remotePlayer?.currentTime || 0,
    duration: remotePlayer?.duration || 0,
    volumeLevel: typeof remotePlayer?.volumeLevel === 'number' ? remotePlayer.volumeLevel : 1,
    isMuted: Boolean(remotePlayer?.isMuted),
    errorMessage: lastErrorMessage,
  };
}

export function subscribeCastChanges(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

export async function requestCastSession(customReceiverId?: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  const initRes = await initGoogleCastSdk(customReceiverId);
  if (!initRes.available || !window.cast?.framework) {
    return {
      ok: false,
      error:
        initRes.reason ||
        'Google Cast SDK is not available in this browser.',
    };
  }

  try {
    const ctx = window.cast.framework.CastContext.getInstance();
    await ctx.requestSession();
    lastErrorMessage = null;
    notifySubscribers();
    return { ok: true };
  } catch (err) {
    const code = typeof err === 'string' ? err : err instanceof Error ? err.message : 'Cast session cancelled';
    return {
      ok: false,
      error:
        code === 'cancel'
          ? 'Cast device selection cancelled.'
          : code === 'receiver_unavailable'
            ? 'No Chromecast receiver devices found on your network.'
            : String(code),
    };
  }
}

export async function loadMediaOnCast(params: {
  url: string;
  title: string;
  contentType?: string;
  currentTime?: number;
  thumbnailUrl?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const fw = window.cast?.framework;
  const cc = window.chrome?.cast;
  if (!fw || !cc) {
    return { ok: false, error: 'Google Cast framework is not initialized.' };
  }

  const session = fw.CastContext.getInstance().getCurrentSession();
  if (!session) {
    return { ok: false, error: 'No active Chromecast session.' };
  }

  const lower = params.url.toLowerCase();
  const inferredType =
    params.contentType ||
    (lower.includes('.m3u8')
      ? 'application/x-mpegurl'
      : lower.includes('.mpd')
        ? 'application/dash+xml'
        : lower.includes('.webm')
          ? 'video/webm'
          : 'video/mp4');

  const mediaInfo = new cc.media.MediaInfo(params.url, inferredType);
  mediaInfo.streamType = cc.media.StreamType.BUFFERED;

  const metadata = new cc.media.GenericMediaMetadata();
  metadata.title = params.title;
  metadata.subtitle = 'VD Player';
  if (params.thumbnailUrl && /^https?:\/\//i.test(params.thumbnailUrl)) {
    metadata.images = [new cc.Image(params.thumbnailUrl)];
  }
  mediaInfo.metadata = metadata;

  const request = new cc.media.LoadRequest(mediaInfo);
  request.autoplay = true;
  request.currentTime = Math.max(0, params.currentTime || 0);

  try {
    await session.loadMedia(request);
    notifySubscribers();
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err || 'Failed to load media on Chromecast receiver');
    return { ok: false, error: msg };
  }
}

export function castPlayOrPause(): void {
  remoteController?.playOrPause();
}

export function castSeekTo(seconds: number): void {
  if (!remotePlayer || !remoteController) return;
  remotePlayer.currentTime = Math.max(0, seconds);
  remoteController.seek();
}

export function castSetVolume(level: number): void {
  if (!remotePlayer || !remoteController) return;
  remotePlayer.volumeLevel = Math.max(0, Math.min(1, level));
  remoteController.setVolumeLevel();
}

export function castToggleMute(): void {
  remoteController?.muteOrUnmute();
}

export function castDisconnect(stopCasting = true): void {
  const fw = window.cast?.framework;
  if (!fw) return;
  fw.CastContext.getInstance().endCurrentSession(stopCasting);
  notifySubscribers();
}
