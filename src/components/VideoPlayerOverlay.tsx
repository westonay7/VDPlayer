import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import type * as DashJsNamespace from 'dashjs';
import {
  ArrowLeft,
  AudioLines,
  Bookmark,
  Captions,
  Cast,
  ChevronLeft,
  ChevronRight,
  FastForward,
  Headphones,
  Info,
  Lock,
  Maximize,
  Minimize,
  Minimize2,
  Moon,
  Music,
  Pause,
  PictureInPicture2,
  Play,
  Power,
  RefreshCw,
  Repeat,
  Rewind,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Sun,
  Unlock,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { audioEngine } from '../services/audioEngine';
import { AspectRatioMode } from '../types/vdplayer';
import { formatDuration, isAudioMedia } from '../utils/formatters';
import {
  castDisconnect,
  castPlayOrPause,
  castSeekTo,
  getCastSnapshot,
  initGoogleCastSdk,
  loadMediaOnCast,
  subscribeCastChanges,
  type CastSnapshot,
} from '../utils/googleCast';
import { CastDialog } from './CastDialog';
import { EqualizerPanel } from './EqualizerPanel';
import { EmbeddedSubtitleTrackOption, SubtitlesPanel } from './SubtitlesPanel';

interface MediaAudioTrack {
  id?: string;
  label?: string;
  language?: string;
  kind?: string;
  enabled: boolean;
}

interface MediaElementWithAudioTracks extends HTMLVideoElement {
  audioTracks?: ArrayLike<MediaAudioTrack>;
  autoPictureInPicture?: boolean;
}

interface DetectedAudioTrack {
  index: number;
  label: string;
  language: string;
  source: 'hls' | 'dash' | 'html5' | 'container';
}

const PLAYBACK_SPEEDS = [0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0, 2.5, 3.0, 4.0];
const ASPECT_MODES: Array<{ id: AspectRatioMode; label: string }> = [
  { id: 'fit', label: 'Fit to Screen' },
  { id: 'fill', label: 'Fill / Crop' },
  { id: 'stretch', label: 'Stretch' },
  { id: '16:9', label: '16:9' },
  { id: '4:3', label: '4:3' },
  { id: '18:9', label: '18:9' },
  { id: '21:9', label: '21:9' },
  { id: 'original', label: 'Original' },
];

export const VideoPlayerOverlay: React.FC = () => {
  const {
    activeSession,
    playerDisplayMode,
    setPlayerDisplayMode,
    shuffleEnabled,
    toggleShuffle,
    closePlayer,
    playNextInQueue,
    playPrevInQueue,
    recordPlayStart,
    updatePlaybackProgress,
    preferences,
    updatePreferences,
    bookmarks,
    addBookmark,
    deleteBookmark,
    subtitles,
    setInspectedVideo,
    showToast,
  } = usePlayer();

  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const dashRef = useRef<DashJsNamespace.MediaPlayerClass | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const pendingStartPosRef = useRef<number>(0);
  const lastSavedPosRef = useRef<{ videoId: string; time: number }>({ videoId: '', time: -1 });
  const networkRetryRef = useRef<number>(0);
  const lastKnownStreamTimeRef = useRef<number>(0);
  const lastMediaSessionUpdateRef = useRef<number>(0);
  const lastCastAutoLoadedUrlRef = useRef<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [networkNotice, setNetworkNotice] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isPipActive, setIsPipActive] = useState(false);
  const [castSnap, setCastSnap] = useState<CastSnapshot>(() =>
    getCastSnapshot(preferences.castReceiverAppId)
  );
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [brightness, setBrightness] = useState(1);
  const [playbackSpeed, setPlaybackSpeed] = useState(
    preferences.rememberPlaybackSpeed ? preferences.defaultPlaybackSpeed : 1.0
  );
  const [aspectMode, setAspectMode] = useState<AspectRatioMode>(preferences.defaultAspectRatio);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [repeatMode, setRepeatMode] = useState<'none' | 'one' | 'all'>('none');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [controlsVisible, setControlsVisible] = useState(true);
  const [isLocked, setIsLocked] = useState(false);
  const [resumePromptPos, setResumePromptPos] = useState<number | null>(null);

  // Panels
  const [activePanel, setActivePanel] = useState<
    'none' | 'speed' | 'aspect' | 'eq' | 'audio' | 'subtitles' | 'bookmarks' | 'tools'
  >('none');
  const [showCastDialog, setShowCastDialog] = useState(false);

  // Audio & Subtitle Tracks
  const [audioTracks, setAudioTracks] = useState<DetectedAudioTrack[]>([]);
  const [activeAudioTrackIndex, setActiveAudioTrackIndex] = useState(0);
  const [activeSubTrackId, setActiveSubTrackId] = useState<string | null>(null);
  const [embeddedSubTracks, setEmbeddedSubTracks] = useState<EmbeddedSubtitleTrackOption[]>([]);
  const [activeEmbeddedSubIndex, setActiveEmbeddedSubIndex] = useState(-1);

  // Advanced tools: A-B Repeat, Sleep Timer, Bookmarks, Adaptive Stream Quality (HLS & DASH)
  const [abRepeat, setAbRepeat] = useState<{ a: number | null; b: number | null }>({
    a: null,
    b: null,
  });
  const [sleepTimerSec, setSleepTimerSec] = useState<number | null>(null);
  const [sleepEndOfVideo, setSleepEndOfVideo] = useState(false);
  const [customSleepMins, setCustomSleepMins] = useState('20');
  const [bookmarkLabel, setBookmarkLabel] = useState('');
  const [streamLevels, setStreamLevels] = useState<Array<{ index: number; label: string }>>([]);
  const [currentStreamLevel, setCurrentStreamLevel] = useState(-1);
  const [streamProtocolLabel, setStreamProtocolLabel] = useState<string | null>(null);

  // Gesture HUD feedback
  const [gestureHud, setGestureHud] = useState<string | null>(null);
  const gestureHudTimerRef = useRef<number | null>(null);
  const pointerStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startTime: number;
    startVol: number;
    startBright: number;
    mode: 'none' | 'seek' | 'bright' | 'vol';
    longPressTimer: number | null;
    wasLongPress: boolean;
    lastTapTime: number;
    lastTapSide: 'left' | 'right' | 'center';
  }>({
    active: false,
    startX: 0,
    startY: 0,
    startTime: 0,
    startVol: 1,
    startBright: 1,
    mode: 'none',
    longPressTimer: null,
    wasLongPress: false,
    lastTapTime: 0,
    lastTapSide: 'center',
  });

  // Floating Mini-Player Position
  const [floatPos, setFloatPos] = useState(() => ({
    x: typeof window !== 'undefined' && window.innerWidth < 640 ? 8 : 24,
    y: typeof window !== 'undefined' && window.innerWidth < 768 ? 72 : 24,
  }));
  const floatDragRef = useRef<{ dragging: boolean; offsetX: number; offsetY: number }>({
    dragging: false,
    offsetX: 0,
    offsetY: 0,
  });

  useEffect(() => {
    const clampFloatPos = () => {
      const miniW = Math.min(window.innerWidth - 16, window.innerWidth >= 640 ? 384 : 304);
      setFloatPos((prev) => ({
        x: Math.max(8, Math.min(Math.max(8, window.innerWidth - miniW - 8), prev.x)),
        y: Math.max(8, Math.min(Math.max(8, window.innerHeight - 220), prev.y)),
      }));
    };
    window.addEventListener('resize', clampFloatPos);
    return () => window.removeEventListener('resize', clampFloatPos);
  }, []);

  const flashHud = useCallback((text: string) => {
    setGestureHud(text);
    if (gestureHudTimerRef.current) window.clearTimeout(gestureHudTimerRef.current);
    gestureHudTimerRef.current = window.setTimeout(() => setGestureHud(null), 1100);
  }, []);

  const [freqBars, setFreqBars] = useState<number[]>(() => Array(20).fill(12));
  const isAudioTrack = activeSession ? isAudioMedia(activeSession.video) : false;

  const scheduleHideControls = useCallback(() => {
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    if (!isPlaying || activePanel !== 'none' || isAudioTrack) return;
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, (preferences.autoHideControlsSeconds || 4) * 1000);
  }, [isPlaying, activePanel, preferences.autoHideControlsSeconds, isAudioTrack]);

  const saveCurrentProgressNow = useCallback(
    (overridePos?: number) => {
      const v = videoRef.current;
      if (!activeSession || !v || activeSession.isPrivate || activeSession.video.sourceType === 'stream') {
        return;
      }
      const pos = overridePos ?? v.currentTime;
      const dur = Number.isFinite(v.duration) ? v.duration : activeSession.video.duration || 0;
      if (!Number.isFinite(pos)) return;
      lastSavedPosRef.current = { videoId: activeSession.video.id, time: pos };
      updatePlaybackProgress(activeSession.video.id, pos, dur);
    },
    [activeSession, updatePlaybackProgress]
  );

  const handleExitPlayer = useCallback(() => {
    saveCurrentProgressNow();
    closePlayer();
  }, [closePlayer, saveCurrentProgressNow]);

  const handleNextTrack = useCallback(() => {
    saveCurrentProgressNow();
    playNextInQueue();
  }, [playNextInQueue, saveCurrentProgressNow]);

  const handlePrevTrack = useCallback(() => {
    saveCurrentProgressNow();
    playPrevInQueue();
  }, [playPrevInQueue, saveCurrentProgressNow]);

  const handleSelectAudioTrack = useCallback(
    (index: number) => {
      const track = audioTracks.find((t) => t.index === index);
      if (!track) return;
      if (track.source === 'hls' && hlsRef.current) {
        hlsRef.current.audioTrack = index;
      } else if (track.source === 'dash' && dashRef.current) {
        const dashTracks = dashRef.current.getTracksFor('audio');
        if (dashTracks[index]) {
          dashRef.current.setCurrentTrack(dashTracks[index]);
        }
      } else if (track.source === 'html5' && videoRef.current) {
        const list = (videoRef.current as MediaElementWithAudioTracks).audioTracks;
        if (list) {
          for (let i = 0; i < list.length; i++) {
            list[i].enabled = i === index;
          }
        }
      }
      setActiveAudioTrackIndex(index);
      flashHud(`Audio: ${track.label}`);
    },
    [audioTracks, flashHud]
  );

  const handleSelectEmbeddedSubTrack = useCallback(
    (index: number) => {
      if (hlsRef.current) {
        hlsRef.current.subtitleTrack = index;
      } else if (dashRef.current) {
        dashRef.current.setTextTrack(index);
      }
      const v = videoRef.current;
      if (v && v.textTracks) {
        for (let i = 0; i < v.textTracks.length; i++) {
          v.textTracks[i].mode = i === index ? 'showing' : 'disabled';
        }
      }
      setActiveEmbeddedSubIndex(index);
      if (index >= 0) {
        const chosen = embeddedSubTracks.find((t) => t.index === index);
        if (chosen) flashHud(`Subtitles: ${chosen.label}`);
      }
    },
    [embeddedSubTracks, flashHud]
  );

  const destroyAdaptiveEngines = useCallback(() => {
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    if (dashRef.current) {
      try {
        dashRef.current.destroy();
      } catch {
        dashRef.current.reset();
      }
      dashRef.current = null;
    }
  }, []);

  const reconnectCurrentStream = useCallback(() => {
    const videoEl = videoRef.current;
    if (!activeSession || !videoEl) return;

    const resumeAt = lastKnownStreamTimeRef.current || videoEl.currentTime || 0;
    pendingStartPosRef.current = resumeAt;
    networkRetryRef.current = 0;
    setPlayerError(null);
    setNetworkNotice('Reconnecting stream...');
    setIsBuffering(true);

    const src = activeSession.srcUrl;
    if (hlsRef.current) {
      hlsRef.current.startLoad(resumeAt > 0.5 ? resumeAt : -1);
      videoEl.play().catch(() => {});
      return;
    }
    if (dashRef.current) {
      dashRef.current.initialize(videoEl, src, true, resumeAt > 0.5 ? resumeAt : 0);
      return;
    }
    videoEl.src = src;
    videoEl.load();
    videoEl.play().catch(() => {});
  }, [activeSession]);

  // Keep Google Cast state synchronized during playback
  useEffect(() => {
    const updateSnap = () => setCastSnap(getCastSnapshot(preferences.castReceiverAppId));
    const unsubscribe = subscribeCastChanges(updateSnap);
    initGoogleCastSdk(preferences.castReceiverAppId).then(updateSnap);
    return unsubscribe;
  }, [preferences.castReceiverAppId]);

  // Auto-transfer network stream to active Chromecast session when source changes
  useEffect(() => {
    if (!activeSession || activeSession.isObjectUrl) return;
    if (!castSnap.isConnected) {
      lastCastAutoLoadedUrlRef.current = null;
      return;
    }
    if (lastCastAutoLoadedUrlRef.current === activeSession.srcUrl) return;

    lastCastAutoLoadedUrlRef.current = activeSession.srcUrl;
    loadMediaOnCast({
      url: activeSession.srcUrl,
      title: activeSession.video.title,
      contentType: activeSession.video.mimeType,
      currentTime: videoRef.current?.currentTime || 0,
      thumbnailUrl: activeSession.video.thumbnailDataUrl,
    }).then((res) => {
      if (res.ok) {
        videoRef.current?.pause();
        showToast(`Streaming on ${castSnap.deviceName || 'Chromecast'}`, 'success');
      }
    });
  }, [activeSession, castSnap.isConnected, castSnap.deviceName, showToast]);

  // Network online / offline monitoring + auto-reconnect on recovery
  useEffect(() => {
    const onOffline = () => {
      setIsOnline(false);
      if (activeSession?.video.sourceType === 'stream') {
        lastKnownStreamTimeRef.current = videoRef.current?.currentTime || lastKnownStreamTimeRef.current;
        setNetworkNotice('Network offline — waiting for connection to resume stream');
      }
    };
    const onOnline = () => {
      setIsOnline(true);
      if (activeSession?.video.sourceType === 'stream' && (networkNotice || playerError)) {
        reconnectCurrentStream();
      } else {
        setNetworkNotice(null);
      }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [activeSession?.video.sourceType, networkNotice, playerError, reconnectCurrentStream]);

  // Background playback & visibility handling
  useEffect(() => {
    if (!activeSession) return;
    const onVisibilityChange = () => {
      const videoEl = videoRef.current;
      if (!videoEl) return;

      if (document.visibilityState === 'hidden') {
        if (preferences.backgroundPlaybackEnabled) {
          audioEngine.resume();
          if (
            preferences.notificationsEnabled &&
            !videoEl.paused &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            try {
              new Notification(`Playing in background · ${activeSession.video.title}`, {
                body: 'Use lock-screen or notification media controls to pause or skip.',
                tag: 'vdplayer-now-playing',
                silent: true,
              });
            } catch {
              // ignore browser notification restrictions
            }
          }
        } else if (!videoEl.paused && !document.pictureInPictureElement) {
          videoEl.pause();
        }
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [activeSession, preferences.backgroundPlaybackEnabled, preferences.notificationsEnabled]);

  // Track native PiP enter/leave events
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onEnter = () => setIsPipActive(true);
    const onLeave = () => setIsPipActive(false);
    v.addEventListener('enterpictureinpicture', onEnter);
    v.addEventListener('leavepictureinpicture', onLeave);
    return () => {
      v.removeEventListener('enterpictureinpicture', onEnter);
      v.removeEventListener('leavepictureinpicture', onLeave);
    };
  }, [activeSession?.video.id]);

  // Attach Video Source + HLS.js / MPEG-DASH (dash.js) + Web Audio EQ + MediaSession Lock-Screen Controls
  useEffect(() => {
    const videoEl = videoRef.current as MediaElementWithAudioTracks | null;
    if (!activeSession || !videoEl) return;

    setPlayerError(null);
    setNetworkNotice(null);
    setIsBuffering(true);
    setAbRepeat({ a: null, b: null });
    setStreamLevels([]);
    setCurrentStreamLevel(-1);
    setEmbeddedSubTracks([]);
    setActiveEmbeddedSubIndex(-1);
    setResumePromptPos(null);
    networkRetryRef.current = 0;

    pendingStartPosRef.current =
      activeSession.startPosition && activeSession.startPosition > 0.5
        ? activeSession.startPosition
        : 0;
    lastKnownStreamTimeRef.current = pendingStartPosRef.current;
    lastSavedPosRef.current = { videoId: activeSession.video.id, time: -1 };

    // Hint Chrome/Android Auto-PiP when user leaves tab if enabled
    try {
      videoEl.autoPictureInPicture = true;
    } catch {
      // unsupported
    }

    const ch = activeSession.video.audioChannels;
    const chLabel =
      ch === 1 ? 'Mono' : ch === 6 ? '5.1 Surround' : ch === 2 ? 'Stereo' : ch ? `${ch}ch` : 'Stereo';
    const codecLabel = activeSession.video.audioCodec || 'AAC / Opus';
    setAudioTracks([
      {
        index: 0,
        label: `Track 1 · ${codecLabel} (${chLabel})`,
        language: 'und',
        source: 'container',
      },
    ]);
    setActiveAudioTrackIndex(0);

    destroyAdaptiveEngines();

    const src = activeSession.srcUrl;
    const lowerSrc = src.toLowerCase();
    const isHls = lowerSrc.includes('.m3u8');
    const isDash = lowerSrc.includes('.mpd');
    setStreamProtocolLabel(isHls ? 'HLS' : isDash ? 'MPEG-DASH' : activeSession.video.sourceType === 'stream' ? 'HTTP(S)' : null);

    const startPlayback = async () => {
      try {
        videoEl.playbackRate = playbackSpeed;
        audioEngine.attach(videoEl, preferences.equalizer);
        await videoEl.play();
        setIsPlaying(true);
        setNetworkNotice(null);
        if (!activeSession.isPrivate) {
          recordPlayStart(activeSession.video);
        }
      } catch {
        setIsPlaying(false);
      }
    };

    let effectDisposed = false;
    if (isHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        fragLoadingMaxRetry: 4,
        manifestLoadingMaxRetry: 3,
      });
      hlsRef.current = hls;
      hls.loadSource(src);
      hls.attachMedia(videoEl);
      hls.on(Hls.Events.MANIFEST_PARSED, (_ev, data) => {
        setStreamLevels(
          data.levels.map((lvl, idx) => ({
            index: idx,
            label: lvl.height ? `${lvl.height}p` : `${Math.round(lvl.bitrate / 1000)}k`,
          }))
        );
        startPlayback();
      });
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, (_ev, data) => {
        if (data.audioTracks.length > 0) {
          setAudioTracks(
            data.audioTracks.map((tr, idx) => ({
              index: idx,
              label: tr.name || tr.lang?.toUpperCase() || `Audio Track ${idx + 1}`,
              language: tr.lang || 'und',
              source: 'hls',
            }))
          );
          setActiveAudioTrackIndex(Math.max(0, hls.audioTrack));
        }
      });
      hls.on(Hls.Events.AUDIO_TRACK_SWITCHED, (_ev, data) => {
        setActiveAudioTrackIndex(data.id);
      });
      hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (_ev, data) => {
        if (data.subtitleTracks.length > 0) {
          setEmbeddedSubTracks(
            data.subtitleTracks.map((tr, idx) => ({
              index: idx,
              label: tr.name || tr.lang?.toUpperCase() || `Track ${idx + 1}`,
              language: tr.lang || 'und',
              source: 'hls',
            }))
          );
          setActiveEmbeddedSubIndex(hls.subtitleTrack);
        }
      });
      hls.on(Hls.Events.SUBTITLE_TRACK_SWITCH, (_ev, data) => {
        setActiveEmbeddedSubIndex(data.id);
      });
      hls.on(Hls.Events.ERROR, (_ev, data) => {
        if (!data.fatal) return;

        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetryRef.current < 4) {
          networkRetryRef.current += 1;
          setNetworkNotice(
            `Network interruption — retrying stream (${networkRetryRef.current}/4)...`
          );
          window.setTimeout(() => {
            if (hlsRef.current === hls && navigator.onLine) {
              hls.startLoad(lastKnownStreamTimeRef.current > 0.5 ? lastKnownStreamTimeRef.current : -1);
            }
          }, networkRetryRef.current * 1500);
          return;
        }

        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && networkRetryRef.current < 2) {
          networkRetryRef.current += 1;
          hls.recoverMediaError();
          return;
        }

        setPlayerError(`HLS stream error: ${data.details}`);
        setIsBuffering(false);
      });
    } else if (isDash) {
      void import('dashjs')
        .then((dashjs) => {
          if (effectDisposed) return;
          if (!dashjs.supportsMediaSource()) {
            videoEl.src = src;
            videoEl.load();
            startPlayback();
            return;
          }
          const dash = dashjs.MediaPlayer().create();
          dashRef.current = dash;
          dash.updateSettings({
            streaming: {
              retryAttempts: { MPD: 3, MediaSegment: 4, InitializationSegment: 3 },
              retryIntervals: { MPD: 1000, MediaSegment: 1000, InitializationSegment: 1000 },
            },
          } as unknown as DashJsNamespace.MediaPlayerSettingClass);

          dash.on(dashjs.MediaPlayer.events.STREAM_INITIALIZED, () => {
            const reps = dash.getRepresentationsByType('video') || [];
            if (reps.length > 0) {
              setStreamLevels(
                reps.map((r, idx) => ({
                  index: idx,
                  label: r.height ? `${r.height}p` : `${Math.round((r.bitrateInKbit || 0))}k`,
                }))
              );
            }
            const dashAudio = dash.getTracksFor('audio') || [];
            if (dashAudio.length > 0) {
              setAudioTracks(
                dashAudio.map((tr, idx) => ({
                  index: idx,
                  label: tr.labels?.[0]?.text || tr.lang?.toUpperCase() || `Audio ${idx + 1}`,
                  language: tr.lang || 'und',
                  source: 'dash',
                }))
              );
            }
            const dashText = dash.getTracksFor('text') || [];
            if (dashText.length > 0) {
              setEmbeddedSubTracks(
                dashText.map((tr, idx) => ({
                  index: idx,
                  label: tr.labels?.[0]?.text || tr.lang?.toUpperCase() || `Track ${idx + 1}`,
                  language: tr.lang || 'und',
                  source: 'dash',
                }))
              );
            }
            setNetworkNotice(null);
            startPlayback();
          });

          dash.on(dashjs.MediaPlayer.events.PLAYBACK_STALLED, () => {
            lastKnownStreamTimeRef.current = videoEl.currentTime || lastKnownStreamTimeRef.current;
            if (!navigator.onLine) {
              setNetworkNotice('Network offline — waiting to resume MPEG-DASH stream');
            }
          });

          dash.on(dashjs.MediaPlayer.events.ERROR, (ev: { error?: { message?: string } }) => {
            lastKnownStreamTimeRef.current = videoEl.currentTime || lastKnownStreamTimeRef.current;
            if (!navigator.onLine) {
              setNetworkNotice('Connection interrupted — waiting to reconnect MPEG-DASH stream');
              setIsBuffering(false);
              return;
            }
            setPlayerError(
              `MPEG-DASH stream error: ${ev?.error?.message || 'Unable to load manifest or segments'}`
            );
            setIsBuffering(false);
          });

          dash.initialize(videoEl, src, true, pendingStartPosRef.current || 0);
        })
        .catch(() => {
          if (!effectDisposed) {
            setPlayerError('Unable to initialize MPEG-DASH playback engine.');
            setIsBuffering(false);
          }
        });
    } else {
      videoEl.src = src;
      videoEl.load();
      startPlayback();
    }

    // Auto-select first matching external subtitle track
    const tracksForVideo = subtitles.filter((s) => s.videoId === activeSession.video.id);
    if (tracksForVideo.length > 0 && preferences.subtitleStyle.enabled) {
      const preferred =
        tracksForVideo.find((t) => t.language === preferences.subtitleStyle.preferredLanguage) ||
        tracksForVideo[0];
      setActiveSubTrackId(preferred.id);
    } else {
      setActiveSubTrackId(null);
    }

    // OS Lock-Screen & Media Notification Controls (MediaSession API)
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: activeSession.video.title,
        artist: activeSession.video.artist || activeSession.video.folderName,
        album: activeSession.video.album || 'VD Player',
        artwork: activeSession.video.thumbnailDataUrl
          ? [{ src: activeSession.video.thumbnailDataUrl, sizes: '480x480', type: 'image/jpeg' }]
          : [],
      });

      const registerAction = (
        action: MediaSessionAction,
        handler: MediaSessionActionHandler | null
      ) => {
        try {
          navigator.mediaSession.setActionHandler(action, handler);
        } catch {
          // ignore unsupported action on older browsers
        }
      };

      registerAction('play', () => videoEl.play().catch(() => {}));
      registerAction('pause', () => videoEl.pause());
      registerAction('stop', () => handleExitPlayer());
      registerAction('nexttrack', () => handleNextTrack());
      registerAction('previoustrack', () => handlePrevTrack());
      registerAction('seekbackward', (details) => {
        const offset = details.seekOffset || preferences.seekIntervalSeconds;
        videoEl.currentTime = Math.max(0, videoEl.currentTime - offset);
      });
      registerAction('seekforward', (details) => {
        const offset = details.seekOffset || preferences.seekIntervalSeconds;
        videoEl.currentTime = Math.min(videoEl.duration || 0, videoEl.currentTime + offset);
      });
      registerAction('seekto', (details) => {
        if (typeof details.seekTime === 'number' && Number.isFinite(details.seekTime)) {
          videoEl.currentTime = Math.max(0, details.seekTime);
          setCurrentTime(videoEl.currentTime);
        }
      });
      registerAction('enterpictureinpicture' as MediaSessionAction, () => {
        if (document.pictureInPictureEnabled && !document.pictureInPictureElement) {
          videoEl.requestPictureInPicture().catch(() => {});
        }
      });
    }

    return () => {
      effectDisposed = true;
      destroyAdaptiveEngines();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSession?.video.id, activeSession?.srcUrl]);

  // Sync embedded subtitle visibility with master subtitle enabled switch
  useEffect(() => {
    const targetIdx = preferences.subtitleStyle.enabled ? activeEmbeddedSubIndex : -1;
    if (hlsRef.current && hlsRef.current.subtitleTrack !== targetIdx) {
      hlsRef.current.subtitleTrack = targetIdx;
    } else if (dashRef.current) {
      dashRef.current.setTextTrack(targetIdx);
    }
    const v = videoRef.current;
    if (v && v.textTracks) {
      for (let i = 0; i < v.textTracks.length; i++) {
        v.textTracks[i].mode = i === targetIdx ? 'showing' : 'disabled';
      }
    }
  }, [preferences.subtitleStyle.enabled, activeEmbeddedSubIndex]);

  // Sync Equalizer state live
  useEffect(() => {
    audioEngine.applyState(preferences.equalizer);
  }, [preferences.equalizer]);

  // Sync Playback Speed
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  // Keep controls visible & animate live frequency bars when playing audio
  useEffect(() => {
    if (isAudioTrack) {
      setControlsVisible(true);
    }
  }, [isAudioTrack, activeSession?.video.id]);

  useEffect(() => {
    const showAudioUi = Boolean(
      activeSession &&
        playerDisplayMode === 'fullscreen' &&
        (isAudioTrack || preferences.equalizer.audioOnlyMode)
    );
    if (!showAudioUi || !isPlaying) {
      setFreqBars(Array(20).fill(14));
      return;
    }

    let rafId = 0;
    const buffer = new Uint8Array(new ArrayBuffer(32));
    let lastTick = 0;

    const tick = (now: number) => {
      if (now - lastTick >= 60) {
        lastTick = now;
        const ok = audioEngine.getFrequencyData(buffer);
        const hasSignal = ok && buffer.some((v) => v > 4);
        const nextBars: number[] = [];
        for (let i = 0; i < 20; i++) {
          if (hasSignal) {
            const raw = buffer[i % buffer.length] || 0;
            nextBars.push(Math.max(12, Math.min(100, Math.round((raw / 255) * 100))));
          } else {
            const wave = Math.sin(now * 0.006 + i * 0.55) * 28 + Math.cos(now * 0.004 + i) * 18;
            nextBars.push(Math.max(14, Math.min(92, Math.round(48 + wave))));
          }
        }
        setFreqBars(nextBars);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [activeSession, playerDisplayMode, isAudioTrack, preferences.equalizer.audioOnlyMode, isPlaying]);

  // Sleep Timer Countdown
  useEffect(() => {
    if (sleepTimerSec === null) return;
    const interval = window.setInterval(() => {
      setSleepTimerSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          videoRef.current?.pause();
          setIsPlaying(false);
          showToast('Sleep timer ended — playback paused', 'info');
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [sleepTimerSec, showToast]);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const togglePlayPause = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    audioEngine.resume();
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
    setControlsVisible(true);
  }, []);

  const seekRelative = useCallback(
    (delta: number) => {
      const v = videoRef.current;
      if (!v) return;
      const target = Math.max(0, Math.min(v.duration || 0, v.currentTime + delta));
      v.currentTime = target;
      setCurrentTime(target);
      flashHud(delta > 0 ? `+${delta}s` : `${delta}s`);
    },
    [flashHud]
  );

  // Keyboard shortcuts when fullscreen player is visible
  useEffect(() => {
    if (!activeSession || playerDisplayMode !== 'fullscreen') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seekRelative(preferences.seekIntervalSeconds);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekRelative(-preferences.seekIntervalSeconds);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const next = Math.min(1, volume + 0.1);
        setVolume(next);
        if (videoRef.current) {
          videoRef.current.volume = next;
          if (next > 0 && videoRef.current.muted) {
            videoRef.current.muted = false;
            setIsMuted(false);
          }
        }
        flashHud(`Volume ${Math.round(next * 100)}%`);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const next = Math.max(0, volume - 0.1);
        setVolume(next);
        if (videoRef.current) videoRef.current.volume = next;
        flashHud(`Volume ${Math.round(next * 100)}%`);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else containerRef.current?.requestFullscreen().catch(() => {});
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setIsMuted((m) => {
          const nextMuted = !m;
          if (videoRef.current) videoRef.current.muted = nextMuted;
          if (!nextMuted && volume === 0) {
            setVolume(0.5);
            if (videoRef.current) videoRef.current.volume = 0.5;
          }
          return nextMuted;
        });
      } else if (e.key.toLowerCase() === 'l') {
        setIsLocked((l) => !l);
      } else if (e.key === '[') {
        if (videoRef.current) {
          videoRef.current.pause();
          videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 1 / 30);
        }
      } else if (e.key === ']') {
        if (videoRef.current) {
          videoRef.current.pause();
          videoRef.current.currentTime = Math.min(
            videoRef.current.duration || 0,
            videoRef.current.currentTime + 1 / 30
          );
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeSession,
    playerDisplayMode,
    togglePlayPause,
    seekRelative,
    preferences.seekIntervalSeconds,
    volume,
    flashHud,
  ]);

  // Active subtitle cue computation
  const activeSubtitleText = useMemo(() => {
    if (!activeSession || !preferences.subtitleStyle.enabled || !activeSubTrackId) return '';
    const track = subtitles.find((t) => t.id === activeSubTrackId);
    if (!track) return '';
    const adjustedTime = currentTime - preferences.subtitleStyle.syncOffsetSeconds;
    const cue = track.cues.find((c) => adjustedTime >= c.start && adjustedTime <= c.end);
    return cue ? cue.text : '';
  }, [
    activeSession,
    preferences.subtitleStyle.enabled,
    preferences.subtitleStyle.syncOffsetSeconds,
    activeSubTrackId,
    subtitles,
    currentTime,
  ]);

  if (!activeSession || playerDisplayMode === 'closed') return null;

  const videoBookmarks = bookmarks.filter((b) => b.videoId === activeSession.video.id);

  // Aspect ratio style
  const getVideoPresentationStyle = (): React.CSSProperties => {
    const base: React.CSSProperties = {
      filter: `brightness(${brightness})`,
      transform: rotationDeg ? `rotate(${rotationDeg}deg)` : undefined,
    };
    switch (aspectMode) {
      case 'fill':
        return { ...base, width: '100%', height: '100%', objectFit: 'cover' };
      case 'stretch':
        return { ...base, width: '100%', height: '100%', objectFit: 'fill' };
      case 'original':
        return { ...base, width: 'auto', height: 'auto', maxWidth: '100%', maxHeight: '100%' };
      case '16:9':
        return { ...base, aspectRatio: '16 / 9', maxHeight: '100%', maxWidth: '100%', objectFit: 'cover' };
      case '4:3':
        return { ...base, aspectRatio: '4 / 3', maxHeight: '100%', maxWidth: '100%', objectFit: 'cover' };
      case '18:9':
        return { ...base, aspectRatio: '18 / 9', maxHeight: '100%', maxWidth: '100%', objectFit: 'cover' };
      case '21:9':
        return { ...base, aspectRatio: '21 / 9', maxHeight: '100%', maxWidth: '100%', objectFit: 'cover' };
      case 'fit':
      default:
        return { ...base, width: '100%', height: '100%', objectFit: 'contain' };
    }
  };

  // Pointer Gesture Handlers (Double-tap seek, Vertical Bright/Vol, Horizontal Seek, Long-press 2x)
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (playerDisplayMode !== 'fullscreen' || isLocked) return;
    if ((e.target as HTMLElement).closest('button, input, select')) return;

    const ps = pointerStateRef.current;
    ps.active = true;
    ps.startX = e.clientX;
    ps.startY = e.clientY;
    ps.startTime = videoRef.current?.currentTime || 0;
    ps.startVol = volume;
    ps.startBright = brightness;
    ps.mode = 'none';
    ps.wasLongPress = false;

    if (ps.longPressTimer) window.clearTimeout(ps.longPressTimer);
    ps.longPressTimer = window.setTimeout(() => {
      if (ps.active && ps.mode === 'none' && videoRef.current) {
        ps.wasLongPress = true;
        videoRef.current.playbackRate = 2.0;
        flashHud('2.0x Speed');
      }
    }, 450);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ps = pointerStateRef.current;
    if (!ps.active || playerDisplayMode !== 'fullscreen' || isLocked) return;
    const dx = e.clientX - ps.startX;
    const dy = e.clientY - ps.startY;
    const sens = preferences.gestureSensitivity || 1.0;

    if (ps.mode === 'none' && (Math.abs(dx) > 16 || Math.abs(dy) > 16)) {
      if (ps.longPressTimer) window.clearTimeout(ps.longPressTimer);
      if (Math.abs(dx) > Math.abs(dy)) {
        ps.mode = 'seek';
      } else {
        const rect = e.currentTarget.getBoundingClientRect();
        ps.mode = ps.startX - rect.left < rect.width / 2 ? 'bright' : 'vol';
      }
    }

    if (ps.mode === 'seek' && videoRef.current && duration > 0) {
      const deltaSec = (dx / 10) * sens;
      const target = Math.max(0, Math.min(duration, ps.startTime + deltaSec));
      videoRef.current.currentTime = target;
      setCurrentTime(target);
      flashHud(`${formatDuration(target)} / ${formatDuration(duration)}`);
    } else if (ps.mode === 'bright') {
      const nextB = Math.max(0.2, Math.min(1.25, ps.startBright - (dy / 220) * sens));
      setBrightness(nextB);
      flashHud(`Brightness ${Math.round((nextB / 1.25) * 100)}%`);
    } else if (ps.mode === 'vol') {
      const nextV = Math.max(0, Math.min(1, ps.startVol - (dy / 220) * sens));
      setVolume(nextV);
      if (videoRef.current) {
        videoRef.current.volume = nextV;
        if (nextV > 0 && videoRef.current.muted) {
          videoRef.current.muted = false;
          setIsMuted(false);
        }
      }
      flashHud(`Volume ${Math.round(nextV * 100)}%`);
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const ps = pointerStateRef.current;
    if (ps.longPressTimer) window.clearTimeout(ps.longPressTimer);

    if (ps.wasLongPress && videoRef.current) {
      videoRef.current.playbackRate = playbackSpeed;
      ps.active = false;
      ps.wasLongPress = false;
      return;
    }

    if (!ps.active) return;
    const wasTap = ps.mode === 'none';
    ps.active = false;
    ps.mode = 'none';

    if (!wasTap || playerDisplayMode !== 'fullscreen') return;

    const now = Date.now();
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const side: 'left' | 'right' | 'center' =
      relX < 0.35 ? 'left' : relX > 0.65 ? 'right' : 'center';

    if (now - ps.lastTapTime < 280 && side !== 'center' && side === ps.lastTapSide && !isLocked) {
      seekRelative(side === 'left' ? -preferences.seekIntervalSeconds : preferences.seekIntervalSeconds);
      ps.lastTapTime = 0;
    } else {
      ps.lastTapTime = now;
      ps.lastTapSide = side;
      setControlsVisible((v) => {
        const next = !v;
        if (next) scheduleHideControls();
        return next;
      });
    }
  };

  const handleTogglePip = async () => {
    const v = videoRef.current;
    if (!v) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await v.requestPictureInPicture();
      } else {
        setPlayerDisplayMode('floating');
        showToast('Switched to Floating Mini-Player', 'info');
      }
    } catch {
      setPlayerDisplayMode('floating');
    }
  };

  const isFloating = playerDisplayMode === 'floating';

  return (
    <div
      ref={containerRef}
      style={
        isFloating
          ? {
              right: `${floatPos.x}px`,
              bottom: `${floatPos.y}px`,
            }
          : undefined
      }
      className={
        isFloating
          ? 'fixed z-50 w-[min(calc(100vw-1rem),19rem)] sm:w-96 rounded-2xl overflow-hidden bg-[#111218] border border-white/15 shadow-2xl'
          : 'fixed inset-0 h-dvh z-50 bg-[#0B0C10] text-white flex flex-col select-none'
      }
    >
      {/* Floating Drag Header & Mini Controls */}
      {isFloating && (
        <div
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            floatDragRef.current = {
              dragging: true,
              offsetX: e.clientX + floatPos.x,
              offsetY: e.clientY + floatPos.y,
            };
          }}
          onPointerMove={(e) => {
            if (!floatDragRef.current.dragging) return;
            const miniW = Math.min(window.innerWidth - 16, window.innerWidth >= 640 ? 384 : 304);
            setFloatPos({
              x: Math.max(8, Math.min(Math.max(8, window.innerWidth - miniW - 8), floatDragRef.current.offsetX - e.clientX)),
              y: Math.max(8, Math.min(Math.max(8, window.innerHeight - 220), floatDragRef.current.offsetY - e.clientY)),
            });
          }}
          onPointerUp={() => {
            floatDragRef.current.dragging = false;
          }}
          className="px-3 py-2 bg-[#1B1D26] flex items-center justify-between gap-2 cursor-move text-white"
        >
          <span className="text-xs font-semibold truncate">{activeSession.video.title}</span>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              onClick={() => seekRelative(-10)}
              aria-label="Rewind 10s"
              className="hidden sm:inline-flex p-1.5 rounded-lg hover:bg-white/10"
            >
              <Rewind className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={togglePlayPause}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="p-1.5 rounded-lg hover:bg-white/10"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={() => seekRelative(10)}
              aria-label="Forward 10s"
              className="hidden sm:inline-flex p-1.5 rounded-lg hover:bg-white/10"
            >
              <FastForward className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleTogglePip}
              aria-label="Native Picture-in-Picture"
              className="p-1.5 rounded-lg hover:bg-white/10"
            >
              <PictureInPicture2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setPlayerDisplayMode('fullscreen')}
              aria-label="Expand to full player"
              className="p-1.5 rounded-lg hover:bg-white/10"
            >
              <Maximize className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleExitPlayer}
              aria-label="Close floating player"
              className="p-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Video / Audio Stage */}
      <div
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        className={`relative flex-1 flex items-center justify-center overflow-hidden bg-black ${
          isFloating ? (isAudioTrack ? 'px-3 py-2.5 bg-[#16171C]' : 'aspect-video') : ''
        }`}
      >
        <video
          ref={videoRef}
          playsInline
          crossOrigin="anonymous"
          style={getVideoPresentationStyle()}
          className={
            (isAudioTrack || preferences.equalizer.audioOnlyMode) && !isFloating
              ? 'opacity-0 pointer-events-none absolute w-px h-px'
              : isAudioTrack && isFloating
                ? 'hidden'
                : ''
          }
          onLoadedMetadata={(e) => {
            const v = e.currentTarget as MediaElementWithAudioTracks;
            const dur = Number.isFinite(v.duration) ? v.duration : 0;
            setDuration(dur);
            setIsBuffering(false);

            // Resume playback safely after metadata/duration are ready (works for local blobs & HLS)
            const resumeAt = pendingStartPosRef.current;
            pendingStartPosRef.current = 0;
            if (resumeAt > 0.5 && (dur <= 0 || resumeAt < dur * 0.96)) {
              v.currentTime = resumeAt;
              setCurrentTime(resumeAt);
              setResumePromptPos(resumeAt);
            } else {
              setResumePromptPos(null);
            }

            // Detect native HTML5 AudioTrackList when exposed by browser
            if (v.audioTracks && v.audioTracks.length > 0) {
              const nativeAudio: DetectedAudioTrack[] = [];
              let activeIdx = 0;
              for (let i = 0; i < v.audioTracks.length; i++) {
                const tr = v.audioTracks[i];
                if (tr.enabled) activeIdx = i;
                nativeAudio.push({
                  index: i,
                  label: tr.label || tr.language?.toUpperCase() || `Audio Track ${i + 1}`,
                  language: tr.language || 'und',
                  source: 'html5',
                });
              }
              setAudioTracks(nativeAudio);
              setActiveAudioTrackIndex(activeIdx);
            }

            // Detect native HTML5 TextTracks for embedded captions when not driven by hls.js
            if (!hlsRef.current && v.textTracks && v.textTracks.length > 0) {
              const nativeSubs: EmbeddedSubtitleTrackOption[] = [];
              let activeSubIdx = -1;
              for (let i = 0; i < v.textTracks.length; i++) {
                const tr = v.textTracks[i];
                if (tr.mode === 'showing') activeSubIdx = i;
                nativeSubs.push({
                  index: i,
                  label: tr.label || tr.language?.toUpperCase() || `Track ${i + 1}`,
                  language: tr.language || 'und',
                  source: 'html5',
                });
              }
              setEmbeddedSubTracks(nativeSubs);
              setActiveEmbeddedSubIndex(activeSubIdx);
            }
          }}
          onWaiting={() => setIsBuffering(true)}
          onStalled={() => {
            if (activeSession.video.sourceType === 'stream') {
              lastKnownStreamTimeRef.current = videoRef.current?.currentTime || lastKnownStreamTimeRef.current;
              setIsBuffering(true);
              if (!navigator.onLine) {
                setNetworkNotice('Network offline — waiting to resume stream');
              }
            }
          }}
          onPlaying={() => {
            setIsBuffering(false);
            setIsPlaying(true);
            setNetworkNotice(null);
            networkRetryRef.current = 0;
            if ('mediaSession' in navigator) {
              navigator.mediaSession.playbackState = 'playing';
            }
            scheduleHideControls();
          }}
          onPause={() => {
            setIsPlaying(false);
            if ('mediaSession' in navigator) {
              navigator.mediaSession.playbackState = 'paused';
            }
            saveCurrentProgressNow();
          }}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            setCurrentTime(v.currentTime);
            if (activeSession.video.sourceType === 'stream' && v.currentTime > 0) {
              lastKnownStreamTimeRef.current = v.currentTime;
            }
            // A-B Repeat check
            if (abRepeat.a !== null && abRepeat.b !== null && v.currentTime >= abRepeat.b) {
              v.currentTime = abRepeat.a;
            }
            // Throttled lock-screen MediaSession position state
            const now = Date.now();
            if (
              'mediaSession' in navigator &&
              typeof navigator.mediaSession.setPositionState === 'function' &&
              now - lastMediaSessionUpdateRef.current >= 1000 &&
              Number.isFinite(v.duration) &&
              v.duration > 0
            ) {
              lastMediaSessionUpdateRef.current = now;
              try {
                navigator.mediaSession.setPositionState({
                  duration: v.duration,
                  playbackRate: v.playbackRate || 1,
                  position: Math.min(v.duration, Math.max(0, v.currentTime)),
                });
              } catch {
                // ignore invalid transient duration
              }
            }
            // Periodic progress save every >= 2 seconds of playback delta
            if (
              activeSession.video.sourceType !== 'stream' &&
              !activeSession.isPrivate &&
              (lastSavedPosRef.current.videoId !== activeSession.video.id ||
                Math.abs(v.currentTime - lastSavedPosRef.current.time) >= 2)
            ) {
              saveCurrentProgressNow(v.currentTime);
            }
          }}
          onEnded={() => {
            setIsPlaying(false);
            if ('mediaSession' in navigator) {
              navigator.mediaSession.playbackState = 'none';
            }
            if (sleepEndOfVideo) {
              saveCurrentProgressNow();
              setSleepEndOfVideo(false);
              showToast('Sleep timer stopped playback at end of video', 'info');
              return;
            }
            if (repeatMode === 'one' && videoRef.current) {
              videoRef.current.currentTime = 0;
              videoRef.current.play().catch(() => {});
              return;
            }
            // Mark completed for playback progress (clears Continue Watching)
            const finishedDur = videoRef.current?.duration || activeSession.video.duration || 0;
            if (finishedDur > 0) {
              saveCurrentProgressNow(finishedDur);
            }
            if (repeatMode === 'all') {
              playNextInQueue({ allowWrap: true });
            } else if (preferences.autoPlayNext && activeSession.queue.length > 1) {
              playNextInQueue({ allowWrap: false });
            }
          }}
          onError={() => {
            setIsBuffering(false);
            if (activeSession.video.sourceType === 'stream') {
              lastKnownStreamTimeRef.current =
                videoRef.current?.currentTime || lastKnownStreamTimeRef.current;
              if (!navigator.onLine) {
                setNetworkNotice('Connection interrupted — will resume automatically when online');
                return;
              }
            }
            setPlayerError(
              'Unable to decode or reach this video source. Check codec compatibility or CORS headers for remote streams.'
            );
          }}
        />

        {/* Floating Audio Mini-Player Info Card */}
        {isFloating && isAudioTrack && (
          <div className="w-full flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#242427] shrink-0 flex items-center justify-center">
              {activeSession.video.thumbnailDataUrl ? (
                <img
                  src={activeSession.video.thumbnailDataUrl}
                  alt={activeSession.video.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Music className="w-5 h-5 text-[#22C55E]" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold truncate">{activeSession.video.title}</p>
              <p className="text-[11px] text-[#A8AAB8] truncate mt-0.5">
                {activeSession.video.artist || activeSession.video.folderName} ·{' '}
                {activeSession.video.extension}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handlePrevTrack}
                disabled={activeSession.queue.length <= 1}
                aria-label="Previous track"
                className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleNextTrack}
                disabled={activeSession.queue.length <= 1}
                aria-label="Next track"
                className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Music Now-Playing / Audio-Only Stage */}
        {(isAudioTrack || preferences.equalizer.audioOnlyMode) && !isFloating && (
          <div className="absolute inset-0 bg-gradient-to-b from-[#1B1F1E] via-[#121317] to-[#0B0C10] flex flex-col items-center justify-center p-6 pb-36 text-center pointer-events-none">
            <div className="w-44 h-44 sm:w-56 sm:h-56 rounded-2xl overflow-hidden bg-[#1D1F25] border border-white/10 shadow-2xl flex items-center justify-center mb-5">
              {activeSession.video.thumbnailDataUrl ? (
                <img
                  src={activeSession.video.thumbnailDataUrl}
                  alt={activeSession.video.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Music className="w-16 h-16 text-[#22C55E]" />
              )}
            </div>

            <h2 className="font-display text-lg sm:text-2xl font-bold max-w-md truncate px-2">
              {activeSession.video.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#A8AAB8] mt-1 truncate max-w-md">
              {activeSession.video.artist || activeSession.video.folderName} ·{' '}
              {activeSession.video.extension}
              {preferences.equalizer.enabled ? ` · EQ ${preferences.equalizer.preset}` : ''}
            </p>

            {/* Real-time Web Audio Frequency Visualizer */}
            <div
              aria-hidden="true"
              className="mt-5 h-10 flex items-end justify-center gap-1.5"
            >
              {freqBars.map((pct, i) => (
                <span
                  key={i}
                  style={{ height: `${pct}%` }}
                  className="w-1.5 rounded-full bg-[#22C55E]/85 transition-[height] duration-75"
                />
              ))}
            </div>
          </div>
        )}

        {/* Live Subtitle Overlay */}
        {activeSubtitleText && !isFloating && (
          <div
            style={{ bottom: `${preferences.subtitleStyle.bottomOffset}px` }}
            className="absolute left-4 right-4 flex justify-center pointer-events-none z-20"
          >
            <div
              style={{
                fontSize: `${preferences.subtitleStyle.fontSize}px`,
                color: preferences.subtitleStyle.textColor,
                backgroundColor: `rgba(0, 0, 0, ${preferences.subtitleStyle.bgOpacity})`,
              }}
              className="px-4 py-1.5 rounded-lg text-center whitespace-pre-line max-w-3xl leading-snug font-medium shadow"
            >
              {activeSubtitleText}
            </div>
          </div>
        )}

        {/* Buffering / Error / Gesture HUD */}
        {isBuffering && !playerError && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-11 h-11 rounded-full border-4 border-white/20 border-t-[#5145E5] animate-spin" />
          </div>
        )}

        {playerError && !isFloating && (
          <div className="absolute inset-0 bg-black/80 flex items-center justify-center p-6 z-30">
            <div className="max-w-md rounded-2xl bg-[#1B1D26] border border-white/10 p-6 text-center">
              <p className="font-semibold text-base text-rose-400">Playback Error</p>
              <p className="text-xs text-[#A8AAB8] mt-2 leading-relaxed">{playerError}</p>
              <div className="mt-5 flex justify-center gap-3">
                <button
                  onClick={() => reconnectCurrentStream()}
                  className="px-4 py-2 rounded-xl bg-[#5145E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Reconnect / Retry
                </button>
                <button
                  onClick={handleExitPlayer}
                  className="px-4 py-2 rounded-xl bg-white/10 text-xs font-semibold"
                >
                  Close Player
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Network Interruption / Recovery Banner */}
        {(networkNotice || !isOnline) && !playerError && !isFloating && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-xl bg-amber-950/90 border border-amber-500/40 text-amber-100 flex items-center gap-3 text-xs shadow-xl">
            <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{networkNotice || 'Network offline — playback may pause on unbuffered segments'}</span>
            {isOnline && activeSession.video.sourceType === 'stream' && (
              <button
                onClick={reconnectCurrentStream}
                className="px-2.5 py-1 rounded-lg bg-amber-500 text-black font-semibold shrink-0"
              >
                Reconnect
              </button>
            )}
          </div>
        )}

        {/* Active Chromecast Control Bar */}
        {castSnap.isConnected && !isFloating && (
          <div className="absolute bottom-28 left-1/2 -translate-x-1/2 z-30 w-[min(92vw,30rem)] px-4 py-2.5 rounded-2xl bg-[#111218]/95 border border-[#5145E5]/50 shadow-2xl flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <Cast className="w-4 h-4 text-[#766AF2] shrink-0" />
              <div className="min-w-0">
                <p className="font-semibold truncate">
                  Casting to {castSnap.deviceName || 'Chromecast'}
                </p>
                <p className="text-[11px] text-[#A8AAB8] font-mono-nums">
                  {formatDuration(castSnap.currentTime)} / {formatDuration(castSnap.duration)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => castSeekTo(Math.max(0, castSnap.currentTime - 10))}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"
                aria-label="Rewind cast"
              >
                <Rewind className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => castPlayOrPause()}
                className="px-2.5 py-1.5 rounded-lg bg-[#5145E5] text-white font-semibold"
                aria-label={castSnap.isPaused ? 'Play on TV' : 'Pause on TV'}
              >
                {castSnap.isPaused ? <Play className="w-3.5 h-3.5 fill-white" /> : <Pause className="w-3.5 h-3.5 fill-white" />}
              </button>
              <button
                onClick={() => castSeekTo(castSnap.currentTime + 10)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"
                aria-label="Forward cast"
              >
                <FastForward className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => {
                  const pos = castSnap.currentTime;
                  castDisconnect(true);
                  if (videoRef.current && pos > 0) {
                    videoRef.current.currentTime = pos;
                    setCurrentTime(pos);
                  }
                }}
                className="p-1.5 rounded-lg bg-rose-500/20 text-rose-400 hover:bg-rose-500/30"
                title="Disconnect Chromecast"
              >
                <Power className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {gestureHud && !isFloating && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 px-5 py-2.5 rounded-xl bg-black/75 backdrop-blur-md text-white font-mono-nums text-sm font-bold pointer-events-none z-30">
            {gestureHud}
          </div>
        )}

        {/* Resume Banner */}
        {resumePromptPos !== null && !isFloating && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-xl bg-[#1B1D26]/95 border border-white/15 flex items-center gap-3 text-xs shadow-xl">
            <span>Resumed from {formatDuration(resumePromptPos)}</span>
            <button
              onClick={() => {
                if (videoRef.current) videoRef.current.currentTime = 0;
                setCurrentTime(0);
                saveCurrentProgressNow(0);
                setResumePromptPos(null);
              }}
              className="text-[#766AF2] font-semibold"
            >
              Restart
            </button>
            <button onClick={() => setResumePromptPos(null)} aria-label="Dismiss">
              <X className="w-3.5 h-3.5 text-[#A8AAB8]" />
            </button>
          </div>
        )}

        {/* Lock Overlay Button */}
        {isLocked && !isFloating && (
          <button
            onClick={() => {
              setIsLocked(false);
              setControlsVisible(true);
            }}
            className="absolute bottom-8 left-8 z-30 px-4 py-2.5 rounded-xl bg-black/70 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-2"
          >
            <Unlock className="w-4 h-4 text-[#766AF2]" /> Unlock Controls
          </button>
        )}

        {/* Fullscreen HUD Controls */}
        {!isFloating && !isLocked && controlsVisible && (
          <>
            {/* Top Bar */}
            <div className="absolute top-0 left-0 right-0 z-20 p-2.5 sm:p-4 sm:px-6 bg-gradient-to-b from-black/85 via-black/45 to-transparent flex items-center justify-between gap-2 sm:gap-4">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                <button
                  onClick={handleExitPlayer}
                  aria-label="Exit player"
                  className="min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:min-w-[42px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <h2 className="font-display text-sm sm:text-base font-bold truncate">
                    {activeSession.video.title}
                  </h2>
                  <p className="text-[11px] text-[#A8AAB8] font-mono-nums truncate">
                    {activeSession.video.extension}
                    {streamProtocolLabel ? ` · ${streamProtocolLabel}` : ''}
                    {activeSession.isPrivate ? ' · AES-GCM Private' : ''}
                    {castSnap.isConnected ? ` · Casting (${castSnap.deviceName || 'TV'})` : ''}
                    {preferences.backgroundPlaybackEnabled ? ' · Bg Audio Ready' : ''}
                    {abRepeat.a !== null && abRepeat.b !== null
                      ? ` · A–B Loop ${formatDuration(abRepeat.a)}–${formatDuration(abRepeat.b)}`
                      : ''}
                    {sleepTimerSec !== null
                      ? ` · Sleep ${formatDuration(sleepTimerSec)}`
                      : sleepEndOfVideo
                        ? ' · Sleep at End'
                        : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
                <button
                  onClick={() => setActivePanel((p) => (p === 'bookmarks' ? 'none' : 'bookmarks'))}
                  title="Video Bookmarks"
                  className="min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl hover:bg-white/15 flex items-center justify-center"
                >
                  <Bookmark className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setShowCastDialog(true)}
                  title={castSnap.isConnected ? `Casting to ${castSnap.deviceName || 'TV'}` : 'Cast to TV'}
                  className={`min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl flex items-center justify-center ${
                    castSnap.isConnected ? 'bg-[#5145E5] text-white' : 'hover:bg-white/15'
                  }`}
                >
                  <Cast className="w-4 h-4" />
                </button>
                <button
                  onClick={handleTogglePip}
                  title={isPipActive ? 'Exit Picture-in-Picture' : 'Picture-in-Picture'}
                  className={`min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl flex items-center justify-center ${
                    isPipActive ? 'bg-[#5145E5] text-white' : 'hover:bg-white/15'
                  }`}
                >
                  <PictureInPicture2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setPlayerDisplayMode('floating')}
                  title="Minimize to Floating Window"
                  className="min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl hover:bg-white/15 flex items-center justify-center"
                >
                  <Minimize2 className="w-4 h-4" />
                </button>
                {activeSession.video.sourceType !== 'stream' && (
                  <button
                    onClick={() => setInspectedVideo(activeSession.video)}
                    title="Media Info"
                    className="hidden sm:flex min-h-[40px] min-w-[40px] rounded-xl hover:bg-white/15 items-center justify-center"
                  >
                    <Info className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Center Quick Controls (hidden on Music stage so artwork stays crisp; bottom bar handles playback) */}
            {!isAudioTrack && !preferences.equalizer.audioOnlyMode && (
              <div className="relative z-10 flex items-center gap-6 sm:gap-10">
                <button
                  onClick={() => seekRelative(-preferences.seekIntervalSeconds)}
                  aria-label="Rewind"
                  className="w-12 h-12 rounded-full bg-black/45 hover:bg-black/65 flex items-center justify-center"
                >
                  <Rewind className="w-5 h-5" />
                </button>

                <button
                  onClick={togglePlayPause}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-16 h-16 rounded-full bg-[#22C55E] hover:bg-[#16A34A] flex items-center justify-center shadow-xl"
                >
                  {isPlaying ? (
                    <Pause className="w-7 h-7 fill-white" />
                  ) : (
                    <Play className="w-7 h-7 fill-white ml-0.5" />
                  )}
                </button>

                <button
                  onClick={() => seekRelative(preferences.seekIntervalSeconds)}
                  aria-label="Fast Forward"
                  className="w-12 h-12 rounded-full bg-black/45 hover:bg-black/65 flex items-center justify-center"
                >
                  <FastForward className="w-5 h-5" />
                </button>
              </div>
            )}

            {/* Bottom Controls Bar */}
            <div className="absolute bottom-0 left-0 right-0 z-20 p-2.5 sm:p-4 sm:px-6 bg-gradient-to-t from-black/90 via-black/60 to-transparent space-y-2 sm:space-y-3">
              {/* Scrubbable Timeline */}
              <div className="relative flex items-center gap-2 sm:gap-3">
                <span className="font-mono-nums text-[11px] sm:text-xs w-10 sm:w-12 text-right">
                  {formatDuration(currentTime)}
                </span>
                <div className="relative flex-1 flex items-center">
                  <input
                    type="range"
                    min={0}
                    max={duration || 1}
                    step={0.1}
                    value={Math.min(currentTime, duration || 1)}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (videoRef.current) videoRef.current.currentTime = val;
                      setCurrentTime(val);
                    }}
                    aria-label="Playback timeline"
                    className="w-full accent-[#5145E5] cursor-pointer"
                  />
                  {/* Bookmark markers */}
                  {duration > 0 &&
                    videoBookmarks.map((bm) => (
                      <span
                        key={bm.id}
                        title={bm.label}
                        style={{ left: `${(bm.timestamp / duration) * 100}%` }}
                        className="absolute -top-1.5 w-1.5 h-1.5 rounded-full bg-amber-400 pointer-events-none"
                      />
                    ))}
                </div>
                <span className="font-mono-nums text-[11px] sm:text-xs w-10 sm:w-12">
                  {formatDuration(duration)}
                </span>
              </div>

              {/* Action Row */}
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-1.5 sm:gap-2">
                <div className="flex items-center justify-between md:justify-start gap-1 sm:gap-2">
                  <div className="flex items-center gap-0.5 sm:gap-1.5">
                    <button
                      onClick={() => setIsLocked(true)}
                      title="Lock controls"
                      className="min-h-[38px] min-w-[38px] rounded-lg hover:bg-white/15 flex items-center justify-center"
                    >
                      <Lock className="w-4 h-4" />
                    </button>
                    <button
                      onClick={togglePlayPause}
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                      className={`min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center ${
                        isAudioTrack || preferences.equalizer.audioOnlyMode
                          ? 'bg-[#22C55E] hover:bg-[#16A34A] text-white'
                          : 'hover:bg-white/15'
                      }`}
                    >
                      {isPlaying ? (
                        <Pause className="w-4 h-4 fill-white" />
                      ) : (
                        <Play className="w-4 h-4 fill-white ml-0.5" />
                      )}
                    </button>
                    <button
                      onClick={handlePrevTrack}
                      disabled={activeSession.queue.length <= 1}
                      title="Previous track"
                      className="min-h-[38px] min-w-[38px] rounded-lg hover:bg-white/15 flex items-center justify-center disabled:opacity-35"
                    >
                      <SkipBack className="w-4 h-4" />
                    </button>
                    <button
                      onClick={handleNextTrack}
                      disabled={activeSession.queue.length <= 1}
                      title="Next track"
                      className="min-h-[38px] min-w-[38px] rounded-lg hover:bg-white/15 flex items-center justify-center disabled:opacity-35"
                    >
                      <SkipForward className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => {
                        setIsMuted((m) => {
                          const nextMuted = !m;
                          if (videoRef.current) videoRef.current.muted = nextMuted;
                          if (!nextMuted && volume === 0) {
                            setVolume(0.5);
                            if (videoRef.current) videoRef.current.volume = 0.5;
                          }
                          return nextMuted;
                        });
                      }}
                      title="Mute / Unmute"
                      className="min-h-[38px] min-w-[38px] rounded-lg hover:bg-white/15 flex items-center justify-center"
                    >
                      {isMuted || volume === 0 ? (
                        <VolumeX className="w-4 h-4" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      onClick={() => {
                        toggleShuffle();
                        flashHud(!shuffleEnabled ? 'Shuffle On' : 'Shuffle Off');
                      }}
                      title={shuffleEnabled ? 'Shuffle On' : 'Shuffle Off'}
                      aria-label="Toggle shuffle"
                      className={`min-h-[38px] min-w-[38px] rounded-lg hover:bg-white/15 flex items-center justify-center ${
                        shuffleEnabled ? 'text-[#22C55E] bg-white/10' : ''
                      }`}
                    >
                      <Shuffle className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() =>
                        setRepeatMode((m) => (m === 'none' ? 'one' : m === 'one' ? 'all' : 'none'))
                      }
                      title={`Repeat: ${repeatMode}`}
                      className={`min-h-[38px] px-2.5 rounded-lg hover:bg-white/15 text-xs font-medium inline-flex items-center gap-1 ${
                        repeatMode !== 'none' ? 'text-[#22C55E]' : ''
                      }`}
                    >
                      <Repeat className="w-3.5 h-3.5" />
                      {repeatMode === 'one' ? '1' : repeatMode === 'all' ? 'All' : ''}
                    </button>
                  </div>

                  <button
                    onClick={() => {
                      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
                      else containerRef.current?.requestFullscreen().catch(() => {});
                    }}
                    aria-label="Toggle fullscreen"
                    className="md:hidden min-h-[38px] min-w-[38px] rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
                  >
                    {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
                  </button>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 md:pb-0">
                  <button
                    onClick={() => setActivePanel((p) => (p === 'speed' ? 'none' : 'speed'))}
                    className="min-h-[36px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 font-mono-nums text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    {playbackSpeed}x
                  </button>

                  {!isAudioTrack && (
                    <button
                      onClick={() => setActivePanel((p) => (p === 'subtitles' ? 'none' : 'subtitles'))}
                      className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                        activePanel === 'subtitles' || preferences.subtitleStyle.enabled
                          ? 'bg-[#22C55E]/80 text-white'
                          : 'bg-white/10 hover:bg-white/20'
                      }`}
                    >
                      <Captions className="w-3.5 h-3.5" /> CC
                    </button>
                  )}

                  <button
                    onClick={() => setActivePanel((p) => (p === 'audio' ? 'none' : 'audio'))}
                    className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      activePanel === 'audio' ? 'bg-[#22C55E] text-white' : 'bg-white/10 hover:bg-white/20'
                    }`}
                  >
                    <AudioLines className="w-3.5 h-3.5" /> Audio
                  </button>

                  <button
                    onClick={() => setActivePanel((p) => (p === 'eq' ? 'none' : 'eq'))}
                    className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      activePanel === 'eq' ? 'bg-[#22C55E] text-white' : 'bg-white/10 hover:bg-white/20'
                    }`}
                  >
                    <Headphones className="w-3.5 h-3.5" /> EQ
                  </button>

                  {!isAudioTrack && (
                    <button
                      onClick={() => setActivePanel((p) => (p === 'aspect' ? 'none' : 'aspect'))}
                      className="min-h-[36px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      {aspectMode.toUpperCase()}
                    </button>
                  )}

                  <button
                    onClick={() => setActivePanel((p) => (p === 'tools' ? 'none' : 'tools'))}
                    className="min-h-[36px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <Sliders className="w-3.5 h-3.5" /> Tools
                  </button>

                  {activeSession.video.sourceType !== 'stream' && (
                    <button
                      onClick={() => setInspectedVideo(activeSession.video)}
                      className="sm:hidden min-h-[36px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Info className="w-3.5 h-3.5" /> Info
                    </button>
                  )}

                  <button
                    onClick={() => {
                      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
                      else containerRef.current?.requestFullscreen().catch(() => {});
                    }}
                    aria-label="Toggle fullscreen"
                    className="hidden md:flex min-h-[36px] min-w-[36px] rounded-lg bg-white/10 hover:bg-white/20 items-center justify-center shrink-0"
                  >
                    {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Contextual Side/Floating Panels */}
        {!isFloating && activePanel !== 'none' && (
          <div className="absolute inset-x-2 bottom-2 sm:inset-x-auto sm:right-4 sm:bottom-24 z-30 flex justify-center sm:block">
            {activePanel === 'eq' && <EqualizerPanel onClose={() => setActivePanel('none')} />}

            {activePanel === 'audio' && (
              <div className="w-full max-w-md sm:w-80 bg-[#111218]/95 backdrop-blur-xl border border-white/15 rounded-2xl p-4 shadow-2xl space-y-3 text-xs max-h-[74dvh] overflow-y-auto">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold flex items-center gap-2">
                    <AudioLines className="w-4 h-4 text-[#766AF2]" /> Audio Tracks & Routing
                  </span>
                  <button
                    onClick={() => setActivePanel('none')}
                    aria-label="Close audio panel"
                    className="p-1 rounded-lg hover:bg-white/10"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-[#A8AAB8]">Available Audio Streams</p>
                  {audioTracks.map((tr) => (
                    <button
                      key={`${tr.source}-${tr.index}`}
                      onClick={() => handleSelectAudioTrack(tr.index)}
                      className={`w-full px-3 py-2 rounded-xl text-left font-medium flex items-center justify-between ${
                        activeAudioTrackIndex === tr.index
                          ? 'bg-[#5145E5] text-white'
                          : 'bg-[#1B1D26] text-[#A8AAB8] hover:text-white'
                      }`}
                    >
                      <span className="truncate">{tr.label}</span>
                      <span className="text-[10px] opacity-75 ml-2 shrink-0">
                        {tr.language !== 'und' ? tr.language.toUpperCase() : tr.source.toUpperCase()}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="pt-2 border-t border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[#A8AAB8]">Channel Pan</span>
                    <div className="flex gap-1">
                      {[
                        { label: 'L', val: -1 },
                        { label: 'Stereo', val: 0 },
                        { label: 'R', val: 1 },
                      ].map((chOpt) => (
                        <button
                          key={chOpt.label}
                          onClick={() =>
                            updatePreferences({
                              equalizer: { ...preferences.equalizer, balance: chOpt.val },
                            })
                          }
                          className={`px-2.5 py-1 rounded-lg font-semibold ${
                            preferences.equalizer.balance === chOpt.val
                              ? 'bg-[#5145E5] text-white'
                              : 'bg-[#1B1D26] text-[#A8AAB8]'
                          }`}
                        >
                          {chOpt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    onClick={() => setActivePanel('eq')}
                    className="w-full py-2 rounded-xl bg-[#1B1D26] hover:bg-white/10 text-[#766AF2] font-semibold"
                  >
                    Open 5-Band Equalizer ({preferences.equalizer.preset})
                  </button>
                </div>
              </div>
            )}

            {activePanel === 'subtitles' && (
              <SubtitlesPanel
                videoId={activeSession.video.id}
                activeTrackId={activeSubTrackId}
                onSelectTrack={setActiveSubTrackId}
                embeddedTracks={embeddedSubTracks}
                activeEmbeddedIndex={activeEmbeddedSubIndex}
                onSelectEmbeddedTrack={handleSelectEmbeddedSubTrack}
                onClose={() => setActivePanel('none')}
              />
            )}

            {activePanel === 'speed' && (
              <div className="w-full max-w-md sm:w-64 bg-[#111218]/95 backdrop-blur-xl border border-white/15 rounded-2xl p-4 shadow-2xl max-h-[74dvh] overflow-y-auto">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-bold">Playback Speed</span>
                  <button onClick={() => setActivePanel('none')}>
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {PLAYBACK_SPEEDS.map((sp) => (
                    <button
                      key={sp}
                      onClick={() => {
                        setPlaybackSpeed(sp);
                        if (preferences.rememberPlaybackSpeed) {
                          updatePreferences({ defaultPlaybackSpeed: sp });
                        }
                        setActivePanel('none');
                      }}
                      className={`py-2 rounded-lg font-mono-nums text-xs font-semibold ${
                        playbackSpeed === sp
                          ? 'bg-[#5145E5] text-white'
                          : 'bg-[#1B1D26] text-[#A8AAB8] hover:text-white'
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activePanel === 'aspect' && (
              <div className="w-full max-w-md sm:w-72 bg-[#111218]/95 backdrop-blur-xl border border-white/15 rounded-2xl p-4 shadow-2xl space-y-3 max-h-[74dvh] overflow-y-auto">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">Display & Aspect Ratio</span>
                  <button onClick={() => setActivePanel('none')}>
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ASPECT_MODES.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => setAspectMode(m.id)}
                      className={`py-2 px-2.5 rounded-lg text-xs font-semibold ${
                        aspectMode === m.id
                          ? 'bg-[#5145E5] text-white'
                          : 'bg-[#1B1D26] text-[#A8AAB8]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <div className="pt-2 border-t border-white/10 flex items-center justify-between">
                  <span className="text-xs text-[#A8AAB8]">Rotate Screen</span>
                  <button
                    onClick={() => setRotationDeg((r) => (r + 90) % 360)}
                    className="px-3 py-1.5 rounded-lg bg-[#1B1D26] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RotateCw className="w-3.5 h-3.5" /> {rotationDeg}°
                  </button>
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-[#A8AAB8] inline-flex items-center gap-1">
                      <Sun className="w-3.5 h-3.5" /> Screen Brightness
                    </span>
                    <span className="font-mono-nums">{Math.round((brightness / 1.25) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1.25}
                    step={0.05}
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    className="w-full accent-[#5145E5]"
                  />
                </div>
              </div>
            )}

            {activePanel === 'bookmarks' && (
              <div className="w-full max-w-md sm:w-80 bg-[#111218]/95 backdrop-blur-xl border border-white/15 rounded-2xl p-4 shadow-2xl space-y-3 max-h-[74dvh] overflow-y-auto">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">Video Bookmarks</span>
                  <button onClick={() => setActivePanel('none')}>
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await addBookmark(
                      activeSession.video.id,
                      currentTime,
                      bookmarkLabel || `At ${formatDuration(currentTime)}`
                    );
                    setBookmarkLabel('');
                  }}
                  className="flex gap-2"
                >
                  <input
                    value={bookmarkLabel}
                    onChange={(e) => setBookmarkLabel(e.target.value)}
                    placeholder={`Note at ${formatDuration(currentTime)}`}
                    className="flex-1 h-9 px-3 rounded-lg bg-[#1B1D26] border border-white/10 text-xs outline-none"
                  />
                  <button
                    type="submit"
                    className="h-9 px-3 rounded-lg bg-[#5145E5] text-white text-xs font-semibold"
                  >
                    Save
                  </button>
                </form>
                <div className="max-h-48 overflow-y-auto space-y-1.5">
                  {videoBookmarks.length === 0 ? (
                    <p className="text-xs text-[#A8AAB8] py-2">No bookmarks saved for this video.</p>
                  ) : (
                    videoBookmarks.map((bm) => (
                      <div
                        key={bm.id}
                        className="p-2 rounded-lg bg-[#1B1D26] flex items-center justify-between gap-2 text-xs"
                      >
                        <button
                          onClick={() => {
                            if (videoRef.current) videoRef.current.currentTime = bm.timestamp;
                            setCurrentTime(bm.timestamp);
                          }}
                          className="flex-1 text-left truncate"
                        >
                          <span className="font-mono-nums text-[#766AF2] mr-2">
                            {formatDuration(bm.timestamp)}
                          </span>
                          <span>{bm.label}</span>
                        </button>
                        <button
                          onClick={() => deleteBookmark(bm.id)}
                          className="text-rose-400 p-1"
                          aria-label="Delete bookmark"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {activePanel === 'tools' && (
              <div className="w-full max-w-md sm:w-80 bg-[#111218]/95 backdrop-blur-xl border border-white/15 rounded-2xl p-4 shadow-2xl space-y-4 text-xs max-h-[74dvh] overflow-y-auto">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">Advanced Playback Tools</span>
                  <button onClick={() => setActivePanel('none')}>
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* A-B Repeat */}
                <div className="p-3 rounded-xl bg-[#1B1D26] space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-[#A8AAB8]">A–B Segment Repeat</p>
                    {abRepeat.a !== null && abRepeat.b !== null && (
                      <span className="text-[11px] font-mono-nums text-[#766AF2]">Looping</span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      onClick={() =>
                        setAbRepeat((s) => ({
                          a: currentTime,
                          b: s.b !== null && s.b > currentTime ? s.b : null,
                        }))
                      }
                      className={`py-1.5 rounded-lg font-mono-nums ${
                        abRepeat.a !== null ? 'bg-[#5145E5] text-white' : 'bg-white/10'
                      }`}
                    >
                      A: {abRepeat.a !== null ? formatDuration(abRepeat.a) : 'Set'}
                    </button>
                    <button
                      onClick={() =>
                        setAbRepeat((s) => ({
                          a: s.a ?? 0,
                          b: currentTime > (s.a ?? 0) ? currentTime : (s.a ?? 0) + 1,
                        }))
                      }
                      className={`py-1.5 rounded-lg font-mono-nums ${
                        abRepeat.b !== null ? 'bg-[#5145E5] text-white' : 'bg-white/10'
                      }`}
                    >
                      B: {abRepeat.b !== null ? formatDuration(abRepeat.b) : 'Set'}
                    </button>
                    <button
                      onClick={() => setAbRepeat({ a: null, b: null })}
                      className="py-1.5 rounded-lg bg-white/10 hover:bg-white/15"
                    >
                      Clear
                    </button>
                  </div>
                  {abRepeat.a !== null && (
                    <button
                      onClick={() => {
                        if (videoRef.current && abRepeat.a !== null) {
                          videoRef.current.currentTime = abRepeat.a;
                          setCurrentTime(abRepeat.a);
                        }
                      }}
                      className="w-full py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-[11px] font-semibold text-[#A8AAB8] hover:text-white"
                    >
                      Jump to Point A ({formatDuration(abRepeat.a)})
                    </button>
                  )}
                </div>

                {/* Frame Step */}
                <div className="p-3 rounded-xl bg-[#1B1D26] flex items-center justify-between">
                  <span className="font-semibold text-[#A8AAB8]">Frame Step</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        if (videoRef.current) {
                          videoRef.current.pause();
                          videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 1 / 30);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-white/10 inline-flex items-center gap-1"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" /> -1f
                    </button>
                    <button
                      onClick={() => {
                        if (videoRef.current) {
                          videoRef.current.pause();
                          videoRef.current.currentTime = Math.min(
                            videoRef.current.duration || 0,
                            videoRef.current.currentTime + 1 / 30
                          );
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-white/10 inline-flex items-center gap-1"
                    >
                      +1f <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Sleep Timer */}
                <div className="p-3 rounded-xl bg-[#1B1D26] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#A8AAB8] inline-flex items-center gap-1">
                      <Moon className="w-3.5 h-3.5" /> Sleep Timer
                    </span>
                    <span className="font-mono-nums text-[#766AF2]">
                      {sleepTimerSec !== null
                        ? formatDuration(sleepTimerSec)
                        : sleepEndOfVideo
                          ? 'End of Video'
                          : 'Off'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {[
                      { label: 'Off', mins: 0 },
                      { label: '5m', mins: 5 },
                      { label: '15m', mins: 15 },
                      { label: '30m', mins: 30 },
                      { label: '60m', mins: 60 },
                    ].map((opt) => {
                      const isActive =
                        opt.mins === 0
                          ? sleepTimerSec === null && !sleepEndOfVideo
                          : sleepTimerSec !== null &&
                            Math.ceil(sleepTimerSec / 60) === opt.mins &&
                            !sleepEndOfVideo;
                      return (
                        <button
                          key={opt.label}
                          onClick={() => {
                            setSleepEndOfVideo(false);
                            setSleepTimerSec(opt.mins === 0 ? null : opt.mins * 60);
                          }}
                          className={`py-1.5 rounded-lg ${
                            isActive ? 'bg-[#5145E5] text-white' : 'bg-white/10 hover:bg-white/15'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                    <button
                      onClick={() => {
                        setSleepTimerSec(null);
                        setSleepEndOfVideo(true);
                      }}
                      className={`py-1.5 rounded-lg ${
                        sleepEndOfVideo ? 'bg-[#5145E5] text-white' : 'bg-white/10 hover:bg-white/15'
                      }`}
                    >
                      End
                    </button>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const mins = Math.max(1, Math.min(480, Math.round(Number(customSleepMins) || 0)));
                      if (!Number.isFinite(mins) || mins <= 0) return;
                      setSleepEndOfVideo(false);
                      setSleepTimerSec(mins * 60);
                    }}
                    className="flex items-center gap-1.5 pt-1"
                  >
                    <input
                      type="number"
                      min={1}
                      max={480}
                      value={customSleepMins}
                      onChange={(e) => setCustomSleepMins(e.target.value)}
                      placeholder="Mins"
                      aria-label="Custom sleep timer minutes"
                      className="flex-1 h-8 px-2.5 rounded-lg bg-white/10 border border-white/10 text-xs font-mono-nums outline-none"
                    />
                    <button
                      type="submit"
                      className="h-8 px-3 rounded-lg bg-[#5145E5] text-white text-xs font-semibold"
                    >
                      Set
                    </button>
                  </form>
                </div>

                {/* Background Playback Toggle */}
                <div className="p-3 rounded-xl bg-[#1B1D26] flex items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-[#A8AAB8] block">Background Playback</span>
                    <span className="text-[11px] text-[#6E7080]">Keep audio &amp; lock-screen controls active</span>
                  </div>
                  <button
                    onClick={() =>
                      updatePreferences({
                        backgroundPlaybackEnabled: !preferences.backgroundPlaybackEnabled,
                      })
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      preferences.backgroundPlaybackEnabled
                        ? 'bg-[#5145E5] text-white'
                        : 'bg-white/10 text-[#A8AAB8]'
                    }`}
                  >
                    {preferences.backgroundPlaybackEnabled ? 'On' : 'Off'}
                  </button>
                </div>

                {/* Adaptive Stream Quality (HLS & MPEG-DASH) */}
                {streamLevels.length > 0 && (
                  <div className="p-3 rounded-xl bg-[#1B1D26] space-y-2">
                    <span className="font-semibold text-[#A8AAB8] block">
                      {streamProtocolLabel || 'Stream'} ABR Quality
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        onClick={() => {
                          if (hlsRef.current) hlsRef.current.currentLevel = -1;
                            if (dashRef.current) {
                              dashRef.current.updateSettings({
                                streaming: { abr: { autoSwitchBitrate: { video: true } } },
                              } as unknown as DashJsNamespace.MediaPlayerSettingClass);
                            }
                            setCurrentStreamLevel(-1);
                          }}
                          className={`px-2.5 py-1 rounded-lg ${
                            currentStreamLevel === -1 ? 'bg-[#5145E5]' : 'bg-white/10'
                          }`}
                        >
                          Auto
                        </button>
                        {streamLevels.map((lvl) => (
                          <button
                            key={lvl.index}
                            onClick={() => {
                              if (hlsRef.current) hlsRef.current.currentLevel = lvl.index;
                              if (dashRef.current) {
                                dashRef.current.updateSettings({
                                  streaming: { abr: { autoSwitchBitrate: { video: false } } },
                                } as unknown as DashJsNamespace.MediaPlayerSettingClass);
                                dashRef.current.setRepresentationForTypeByIndex('video', lvl.index);
                              }
                            setCurrentStreamLevel(lvl.index);
                          }}
                          className={`px-2.5 py-1 rounded-lg font-mono-nums ${
                            currentStreamLevel === lvl.index ? 'bg-[#5145E5]' : 'bg-white/10'
                          }`}
                        >
                          {lvl.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Floating Mini-Player Progress Footer */}
      {isFloating && (
        <div className="px-3 py-1.5 bg-[#1B1D26] border-t border-white/10 flex items-center gap-2 text-[11px] font-mono-nums text-[#A8AAB8]">
          <span>{formatDuration(currentTime)}</span>
          <div className="flex-1 h-1 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-[#5145E5]"
              style={{ width: `${duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0}%` }}
            />
          </div>
          <span>{formatDuration(duration)}</span>
        </div>
      )}

      {showCastDialog && (
        <CastDialog
          videoEl={videoRef.current}
          videoTitle={activeSession.video.title}
          streamUrl={!activeSession.isObjectUrl ? activeSession.srcUrl : undefined}
          contentType={activeSession.video.mimeType}
          thumbnailUrl={activeSession.video.thumbnailDataUrl}
          currentTime={currentTime}
          isLocalObjectUrl={activeSession.isObjectUrl}
          customReceiverId={preferences.castReceiverAppId}
          onSyncLocalTime={(t) => {
            if (videoRef.current) {
              videoRef.current.currentTime = t;
              setCurrentTime(t);
            }
          }}
          onClose={() => setShowCastDialog(false)}
        />
      )}
    </div>
  );
};
