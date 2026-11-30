import React, { useEffect, useState } from 'react';
import {
  Cast,
  CheckCircle2,
  FastForward,
  Info,
  Loader2,
  Pause,
  Play,
  Power,
  Rewind,
  Tv,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  castDisconnect,
  castPlayOrPause,
  castSeekTo,
  castSetVolume,
  castToggleMute,
  getCastSnapshot,
  initGoogleCastSdk,
  loadMediaOnCast,
  requestCastSession,
  subscribeCastChanges,
  type CastSnapshot,
} from '../utils/googleCast';
import { formatDuration } from '../utils/formatters';

interface CastDialogProps {
  videoEl: HTMLVideoElement | null;
  videoTitle: string;
  streamUrl?: string;
  contentType?: string;
  thumbnailUrl?: string;
  currentTime?: number;
  isLocalObjectUrl: boolean;
  customReceiverId?: string;
  onSyncLocalTime?: (time: number) => void;
  onClose: () => void;
}

type RemoteState = 'disconnected' | 'connecting' | 'connected';

export const CastDialog: React.FC<CastDialogProps> = ({
  videoEl,
  videoTitle,
  streamUrl,
  contentType,
  thumbnailUrl,
  currentTime = 0,
  isLocalObjectUrl,
  customReceiverId,
  onSyncLocalTime,
  onClose,
}) => {
  const [castSnap, setCastSnap] = useState<CastSnapshot>(() =>
    getCastSnapshot(customReceiverId)
  );
  const [initializingSdk, setInitializingSdk] = useState(true);
  const [castingBusy, setCastingBusy] = useState(false);

  const [remoteSupported, setRemoteSupported] = useState(false);
  const [remoteAvailability, setRemoteAvailability] = useState<'unknown' | 'available' | 'none'>('unknown');
  const [remoteState, setRemoteState] = useState<RemoteState>('disconnected');
  const [statusMessage, setStatusMessage] = useState('');
  const [showSetupDocs, setShowSetupDocs] = useState(false);

  // Initialize Google Cast Web Sender SDK & subscribe to live receiver updates
  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (active) setCastSnap(getCastSnapshot(customReceiverId));
    };
    const unsubscribe = subscribeCastChanges(refresh);

    setInitializingSdk(true);
    initGoogleCastSdk(customReceiverId).then(() => {
      if (active) {
        setInitializingSdk(false);
        refresh();
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [customReceiverId]);

  // Also monitor W3C Remote Playback API for non-Cast / AirPlay receivers
  useEffect(() => {
    const remote = (videoEl as HTMLVideoElement & {
      remote?: {
        state: RemoteState;
        watchAvailability: (cb: (available: boolean) => void) => Promise<number>;
        cancelWatchAvailability: (id?: number) => Promise<void>;
        prompt: () => Promise<void>;
        addEventListener: (ev: string, fn: () => void) => void;
        removeEventListener: (ev: string, fn: () => void) => void;
      };
    })?.remote;

    if (!remote) {
      setRemoteSupported(false);
      return;
    }

    setRemoteSupported(true);
    setRemoteState(remote.state || 'disconnected');

    let watchId: number | undefined;
    remote
      .watchAvailability((available) => {
        setRemoteAvailability(available ? 'available' : 'none');
      })
      .then((id) => {
        watchId = id;
      })
      .catch(() => {
        setRemoteAvailability('unknown');
      });

    const syncState = () => setRemoteState(remote.state || 'disconnected');
    remote.addEventListener('connecting', syncState);
    remote.addEventListener('connect', syncState);
    remote.addEventListener('disconnect', syncState);

    return () => {
      if (watchId !== undefined) {
        remote.cancelWatchAvailability(watchId).catch(() => {});
      }
      remote.removeEventListener('connecting', syncState);
      remote.removeEventListener('connect', syncState);
      remote.removeEventListener('disconnect', syncState);
    };
  }, [videoEl]);

  const handleGoogleCastDiscover = async () => {
    setStatusMessage('');
    setCastingBusy(true);
    try {
      const res = await requestCastSession(customReceiverId);
      if (!res.ok) {
        setStatusMessage(res.error || 'Could not start Chromecast session.');
        return;
      }

      if (!isLocalObjectUrl && streamUrl) {
        const loadRes = await loadMediaOnCast({
          url: streamUrl,
          title: videoTitle,
          contentType,
          currentTime,
          thumbnailUrl,
        });
        if (loadRes.ok) {
          videoEl?.pause();
        } else if (loadRes.error) {
          setStatusMessage(`Connected to TV, media load failed: ${loadRes.error}`);
        }
      }
    } finally {
      setCastingBusy(false);
    }
  };

  const handleSendCurrentMedia = async () => {
    if (!streamUrl || isLocalObjectUrl) return;
    setStatusMessage('');
    setCastingBusy(true);
    try {
      const res = await loadMediaOnCast({
        url: streamUrl,
        title: videoTitle,
        contentType,
        currentTime,
        thumbnailUrl,
      });
      if (res.ok) {
        videoEl?.pause();
      } else {
        setStatusMessage(res.error || 'Failed to send stream to receiver');
      }
    } finally {
      setCastingBusy(false);
    }
  };

  const handleDisconnectCast = () => {
    const resumeTime = castSnap.currentTime;
    castDisconnect(true);
    if (resumeTime > 0 && onSyncLocalTime) {
      onSyncLocalTime(resumeTime);
    }
    setStatusMessage('Disconnected from Chromecast receiver.');
  };

  const handlePromptRemotePlayback = async () => {
    setStatusMessage('');
    const remote = (videoEl as HTMLVideoElement & {
      remote?: { prompt: () => Promise<void> };
    })?.remote;
    if (!remote) return;

    try {
      await remote.prompt();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No compatible wireless display receiver found.';
      setStatusMessage(msg);
    }
  };

  const castStateLabel =
    castSnap.castState === 'CONNECTED'
      ? `Connected · ${castSnap.deviceName || 'Chromecast'}`
      : castSnap.castState === 'CONNECTING'
        ? 'Connecting to Chromecast...'
        : castSnap.castState === 'NOT_CONNECTED'
          ? 'Chromecast devices discovered on LAN'
          : 'No Chromecast receivers discovered';

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="max-w-md w-full max-h-[90dvh] overflow-y-auto bg-[#1B1D26] text-white rounded-2xl border border-white/15 p-4 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Cast className="w-5 h-5 text-[#766AF2]" />
            <h3 className="font-display text-lg font-bold">Cast to TV & Chromecast</h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Close cast dialog"
            className="p-1.5 rounded-lg hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 rounded-xl bg-[#111218] border border-white/8">
          <div className="flex items-center gap-3">
            <Tv className="w-5 h-5 text-[#766AF2] shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold truncate">{videoTitle}</p>
              <p className="text-xs text-[#A8AAB8] mt-0.5">
                {initializingSdk ? (
                  <span className="inline-flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" /> Initializing Google Cast SDK...
                  </span>
                ) : castSnap.sdkAvailable ? (
                  castStateLabel
                ) : (
                  `Remote Playback: ${remoteState}`
                )}
              </p>
            </div>
          </div>
        </div>

        {isLocalObjectUrl && (
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 flex items-start gap-2.5">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
            <span>
              Browser-local Blob/Device files cannot be fetched directly by external Chromecast hardware
              without a LAN media server. Use HTTP/HTTPS, HLS, or MPEG-DASH streams for direct TV playback,
              or cast your Chrome tab.
            </span>
          </div>
        )}

        {/* Active Chromecast Remote Controls */}
        {castSnap.sdkAvailable && castSnap.isConnected && (
          <div className="p-4 rounded-xl bg-[#111218] border border-[#5145E5]/40 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-emerald-400 inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Casting to {castSnap.deviceName || 'Chromecast'}
              </span>
              <button
                onClick={handleDisconnectCast}
                className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-400 text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <Power className="w-3 h-3" /> Disconnect
              </button>
            </div>

            {castSnap.mediaTitle && (
              <p className="text-xs text-[#A8AAB8] truncate">Now Playing: {castSnap.mediaTitle}</p>
            )}

            {!isLocalObjectUrl && streamUrl && (
              <button
                onClick={handleSendCurrentMedia}
                disabled={castingBusy}
                className="w-full py-2 rounded-lg bg-white/8 hover:bg-white/15 text-xs font-semibold"
              >
                {castingBusy ? 'Sending stream...' : 'Send Current Stream to TV'}
              </button>
            )}

            {castSnap.isMediaLoaded && (
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center gap-2 text-[11px] font-mono-nums text-[#A8AAB8]">
                  <span>{formatDuration(castSnap.currentTime)}</span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, castSnap.duration || 1)}
                    value={Math.min(castSnap.currentTime, castSnap.duration || 1)}
                    onChange={(e) => castSeekTo(Number(e.target.value))}
                    className="flex-1 accent-[#5145E5]"
                    aria-label="Seek cast playback"
                  />
                  <span>{formatDuration(castSnap.duration)}</span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => castSeekTo(Math.max(0, castSnap.currentTime - 10))}
                      className="p-2 rounded-lg bg-white/10 hover:bg-white/15"
                      aria-label="Rewind 10 seconds on TV"
                    >
                      <Rewind className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => castPlayOrPause()}
                      className="px-4 py-2 rounded-lg bg-[#5145E5] hover:bg-[#4338CA] text-white inline-flex items-center gap-1.5 text-xs font-semibold"
                    >
                      {castSnap.isPaused ? (
                        <>
                          <Play className="w-3.5 h-3.5 fill-white" /> Play
                        </>
                      ) : (
                        <>
                          <Pause className="w-3.5 h-3.5 fill-white" /> Pause
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => castSeekTo(castSnap.currentTime + 10)}
                      className="p-2 rounded-lg bg-white/10 hover:bg-white/15"
                      aria-label="Forward 10 seconds on TV"
                    >
                      <FastForward className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => castToggleMute()}
                      className="p-2 rounded-lg bg-white/10 hover:bg-white/15"
                      aria-label={castSnap.isMuted ? 'Unmute TV' : 'Mute TV'}
                    >
                      {castSnap.isMuted ? (
                        <VolumeX className="w-4 h-4 text-rose-400" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={castSnap.isMuted ? 0 : castSnap.volumeLevel}
                      onChange={(e) => castSetVolume(Number(e.target.value))}
                      className="w-20 accent-[#5145E5]"
                      aria-label="TV volume"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Discovery Actions */}
        {statusMessage && <p className="text-xs text-amber-400">{statusMessage}</p>}

        {castSnap.sdkAvailable ? (
          !castSnap.isConnected && (
            <button
              onClick={handleGoogleCastDiscover}
              disabled={castingBusy}
              className="w-full min-h-[44px] rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Cast className="w-4 h-4" />
              {castingBusy
                ? 'Searching Receivers...'
                : castSnap.castState === 'NO_DEVICES_AVAILABLE'
                  ? 'Scan for Chromecast Devices'
                  : 'Connect to Chromecast Device'}
            </button>
          )
        ) : (
          <div className="space-y-3">
            {castSnap.errorMessage && (
              <p className="text-xs text-[#A8AAB8]">{castSnap.errorMessage}</p>
            )}
            {remoteSupported ? (
              <>
                <p className="text-xs text-[#A8AAB8]">
                  {remoteAvailability === 'available'
                    ? 'Compatible Remote Playback receiver detected on your network.'
                    : 'Using W3C Remote Playback API fallback (AirPlay / wireless display).'}
                </p>
                <button
                  onClick={handlePromptRemotePlayback}
                  className="w-full min-h-[44px] rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  <Cast className="w-4 h-4" />
                  {remoteState === 'connected'
                    ? 'Manage Wireless Display'
                    : 'Select Wireless Receiver'}
                </button>
              </>
            ) : (
              <p className="text-xs text-[#A8AAB8]">
                Neither Google Cast Sender SDK nor the W3C Remote Playback API is exposed in this
                browser session. Open in Google Chrome on HTTPS/localhost to discover Chromecast devices.
              </p>
            )}
          </div>
        )}

        {/* Receiver & Credential Documentation */}
        <div className="pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={() => setShowSetupDocs((s) => !s)}
            className="text-[11px] font-semibold text-[#766AF2] hover:underline"
          >
            {showSetupDocs ? 'Hide Cast Receiver Requirements' : 'Cast Receiver & SDK Requirements'}
          </button>
          {showSetupDocs && (
            <div className="mt-2 p-3 rounded-xl bg-[#111218] text-[11px] text-[#A8AAB8] space-y-1.5 leading-relaxed">
              <p>
                Active Receiver ID:{' '}
                <span className="font-mono-nums text-white">{castSnap.receiverAppId}</span>
              </p>
              <p>
                Uses Google Cast Default Media Receiver (<code className="text-white">CC1AD845</code>)
                by default. For branded receivers, register an App ID in the Google Cast SDK Developer
                Console and set <code className="text-white">VITE_CAST_RECEIVER_APP_ID</code> or configure
                it in Settings &gt; Casting.
              </p>
              <p>
                Chromecast receivers require HTTPS/HTTP URLs with CORS headers (
                <code className="text-white">Access-Control-Allow-Origin</code>) on HLS/DASH manifests.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
