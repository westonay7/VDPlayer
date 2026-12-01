import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AccountDeviceSummary,
  AppRoute,
  BookmarkItem,
  DeviceFolderLink,
  FolderItem,
  LaunchStage,
  PlaybackHistoryItem,
  Playlist,
  PrivateVaultConfig,
  PrivateVideoMeta,
  StreamHistoryItem,
  SubtitleTrack,
  TrashItem,
  UserPreferences,
  UserProfile,
  VideoItem,
} from '../types/vdplayer';
import {
  DEFAULT_PREFERENCES,
  DEFAULT_PROFILE,
  DEFAULT_VAULT_CONFIG,
  dbService,
} from '../services/db';
import {
  decryptBlob,
  deriveWrappingKey,
  encryptBlob,
  generateBiometricWrappingKey,
  generateRecoveryKey,
  generateSaltBase64,
  generateVaultMasterKey,
  hashSecret,
  unwrapMasterKey,
  verifyWebAuthnAssertion,
  wrapMasterKey,
} from '../utils/cryptoVault';
import {
  createVideoItemFromFile,
  generateStarterSampleVideos,
} from '../utils/mediaEngine';
import {
  collectDeviceMediaFromDirectory,
  collectDeviceMediaFromOPFS,
  createVideoItemFromDeviceHandle,
  CurrentDeviceInfo,
  getCurrentDeviceInfo,
  getOpfsFileByRelativePath,
  isDirectoryPickerAvailable,
  isEmbeddedCrossOriginFrame,
  markCurrentDeviceAsAccountCreationDevice,
  pickDeviceVideoDirectory,
  queryDirectoryReadPermission,
  requestDirectoryReadPermission,
  SUPPORTED_AUDIO_EXTENSIONS,
  SUPPORTED_VIDEO_EXTENSIONS,
} from '../utils/deviceLibrary';
import { isAudioMedia } from '../utils/formatters';
import { parseSubtitleContent } from '../utils/subtitleParser';
import { reload } from 'firebase/auth';
import {
  authenticateWithGooglePopup,
  changeFirebasePassword,
  checkFirebaseEmailVerified,
  clearGoogleSession,
  deleteFirebaseAccountWithPassword,
  firebaseAuth,
  formatFirebaseAuthError,
  getFirebaseErrorCode,
  initGoogleAuth,
  registerWithEmailAndSendVerification,
  resendFirebaseVerificationEmail,
  sendFirebasePasswordReset,
  signInWithFirebaseEmail,
  updateFirebaseDisplayName,
  verifyEmailWithOobCode,
  waitForInitialFirebaseUser,
} from '../services/googleAuth';
import {
  deleteFirestoreUserProfile,
  fetchAccountDevicesAndVideosFromFirestore,
  syncDeviceCatalogToFirestore,
  updateFirestoreLastSynced,
  updateFirestoreProfileName,
  updateFirestoreProfilePlan,
  upsertVerifiedUserProfileToFirestore,
} from '../services/firestoreProfile';
import { listActivePlayPurchases } from '../utils/playBilling';

export interface ActivePlaybackSession {
  video: VideoItem;
  srcUrl: string;
  isObjectUrl: boolean;
  isPrivate: boolean;
  queue: VideoItem[];
  queueIndex: number;
  startPosition?: number;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'error';
}

interface PlayerContextValue {
  // Lifecycle
  isHydrated: boolean;
  launchStage: LaunchStage;
  setLaunchStage: (stage: LaunchStage) => void;
  route: AppRoute;
  setRoute: (route: AppRoute) => void;
  pendingFolderId: string | null;
  setPendingFolderId: (id: string | null) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;

  // Library Data
  videos: VideoItem[];
  folders: FolderItem[];
  playlists: Playlist[];
  history: PlaybackHistoryItem[];
  bookmarks: BookmarkItem[];
  subtitles: SubtitleTrack[];
  trash: TrashItem[];
  streamHistory: StreamHistoryItem[];
  preferences: UserPreferences;
  profile: UserProfile;
  storageEstimate: { usageBytes: number; quotaBytes: number };

  // Private Vault
  vaultConfig: PrivateVaultConfig;
  vaultUnlocked: boolean;
  privateVideos: PrivateVideoMeta[];
  setupVaultPin: (pin: string) => Promise<{ recoveryKey: string }>;
  unlockVaultWithPin: (pin: string) => Promise<boolean>;
  unlockVaultWithRecovery: (recoveryKey: string, newPin: string) => Promise<boolean>;
  changeVaultPin: (currentPin: string, newPin: string) => Promise<boolean>;
  lockVault: () => void;
  enableBiometricVault: () => Promise<boolean>;
  disableBiometricVault: () => Promise<void>;
  unlockVaultWithBiometric: () => Promise<boolean>;
  updateVaultAutoLock: (minutes: number) => Promise<void>;
  moveVideoToPrivate: (videoId: string) => Promise<void>;
  importFilesToPrivate: (files: FileList | File[]) => Promise<void>;
  restorePrivateVideo: (privateId: string) => Promise<void>;
  renamePrivateVideo: (privateId: string, newTitle: string) => Promise<void>;
  deletePrivateVideo: (privateId: string) => Promise<void>;
  wipePrivateVault: () => Promise<void>;
  playPrivateVideo: (meta: PrivateVideoMeta) => Promise<void>;

  // Playback
  activeSession: ActivePlaybackSession | null;
  playerDisplayMode: 'fullscreen' | 'floating' | 'closed';
  setPlayerDisplayMode: (mode: 'fullscreen' | 'floating' | 'closed') => void;
  shuffleEnabled: boolean;
  toggleShuffle: () => void;
  playVideo: (
    video: VideoItem,
    queue?: VideoItem[],
    forceRestart?: boolean,
    startAtSeconds?: number
  ) => Promise<void>;
  playStreamUrl: (url: string, title?: string) => Promise<void>;
  playNextInQueue: (options?: { allowWrap?: boolean }) => Promise<void>;
  playPrevInQueue: () => Promise<void>;
  closePlayer: () => void;
  updatePlaybackProgress: (videoId: string, position: number, duration: number) => Promise<void>;
  recordPlayStart: (video: VideoItem) => Promise<void>;

  // Automatic Device Discovery & Zero-Copy Device Folders
  isScanning: boolean;
  scanStatus: { current: number; total: number; label: string };
  currentDeviceInfo: CurrentDeviceInfo;
  accountDevices: AccountDeviceSummary[];
  deviceDirectories: DeviceFolderLink[];
  needsDeviceReconnect: boolean;
  deviceScanStatus: 'idle' | 'scanning' | 'ready' | 'needs-permission' | 'needs-folder-link';
  deviceLaunchPromptDismissed: boolean;
  dismissDeviceLaunchPrompt: () => void;
  runAutomaticDeviceDiscovery: (options?: {
    fromUserGesture?: boolean;
    requestPermissions?: boolean;
  }) => Promise<number>;
  connectDeviceFolder: () => Promise<{
    ok: boolean;
    cancelled?: boolean;
    fallbackNeeded?: boolean;
    count?: number;
  }>;
  reconnectDeviceDirectories: () => Promise<number>;
  syncAllDeviceDirectories: (requestPermissions?: boolean) => Promise<{
    syncedCount: number;
    addedCount: number;
    needsReconnect: boolean;
  }>;
  unlinkDeviceDirectory: (dirId: string) => Promise<void>;
  importFiles: (files: FileList | File[], targetFolderName?: string) => Promise<VideoItem[]>;
  importStarterSamples: () => Promise<void>;
  refreshStorageEstimate: () => Promise<void>;

  // Video Actions
  toggleFavorite: (videoId: string) => Promise<void>;
  renameVideo: (videoId: string, newTitle: string) => Promise<void>;
  moveVideoToFolder: (videoId: string, folderId: string) => Promise<void>;
  copyVideoToFolder: (videoId: string, folderId: string) => Promise<void>;
  moveToTrash: (videoIds: string[]) => Promise<void>;
  restoreFromTrash: (trashIds: string[]) => Promise<void>;
  permanentlyDeleteTrash: (trashIds: string[]) => Promise<void>;
  emptyTrash: () => Promise<void>;

  // Folders
  createFolder: (name: string) => Promise<FolderItem>;
  renameFolder: (folderId: string, name: string) => Promise<void>;
  deleteFolder: (folderId: string) => Promise<void>;
  toggleFolderHidden: (folderId: string) => Promise<void>;
  toggleFolderExcluded: (folderId: string) => Promise<void>;

  // Playlists
  createPlaylist: (name: string, videoIds?: string[]) => Promise<Playlist>;
  renamePlaylist: (playlistId: string, name: string) => Promise<void>;
  deletePlaylist: (playlistId: string) => Promise<void>;
  addVideosToPlaylist: (playlistId: string, videoIds: string[]) => Promise<void>;
  removeVideoFromPlaylist: (playlistId: string, videoId: string) => Promise<void>;
  reorderPlaylistVideo: (playlistId: string, fromIndex: number, toIndex: number) => Promise<void>;

  // Bookmarks & Subtitles
  addBookmark: (videoId: string, timestamp: number, label: string) => Promise<void>;
  deleteBookmark: (bookmarkId: string) => Promise<void>;
  addSubtitleTrackFromFile: (videoId: string, file: File) => Promise<SubtitleTrack | null>;
  saveSubtitleTrack: (track: SubtitleTrack) => Promise<void>;
  deleteSubtitleTrack: (trackId: string) => Promise<void>;

  // History
  removeHistoryItem: (id: string) => Promise<void>;
  clearAllHistory: () => Promise<void>;
  removeContinueWatching: (videoId: string) => Promise<void>;
  removeStreamHistoryItem: (id: string) => Promise<void>;
  clearStreamHistory: () => Promise<void>;

  // Preferences & Account
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  completeOnboarding: () => Promise<void>;
  exportLibraryBackupJson: () => string;
  authBusy: boolean;
  pendingVerificationEmail: string | null;
  gmailAuthorizedNotice: {
    ok: boolean;
    email: string;
    accountReady?: boolean;
    error?: string;
  } | null;
  dismissGmailAuthorizedNotice: () => void;
  signUp: (
    name: string,
    email: string,
    password: string
  ) => Promise<{ ok: boolean; verificationSent?: boolean; error?: string; errorCode?: string }>;
  resendVerificationEmail: () => Promise<{ ok: boolean; error?: string }>;
  checkEmailVerificationStatus: () => Promise<{ ok: boolean; verified: boolean; error?: string }>;
  cancelPendingVerification: () => Promise<void>;
  signIn: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; verificationRequired?: boolean; error?: string; errorCode?: string }>;
  signInWithGoogle: () => Promise<{
    ok: boolean;
    error?: string;
  }>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  resetPasswordWithRecovery: (email: string, recoveryCode: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  changeAccountPassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  updateAccountName: (newName: string) => Promise<{ ok: boolean; error?: string }>;
  verifyPlayEntitlements: () => Promise<{ supported: boolean; activeSku?: string }>;
  signOut: () => Promise<void>;
  syncAccountData: () => Promise<void>;
  restoreAccountData: () => Promise<void>;
  deleteAccount: (password: string) => Promise<{ ok: boolean; error?: string }>;

  // Inspect Video Modal
  inspectedVideo: VideoItem | null;
  setInspectedVideo: (v: VideoItem | null) => void;

  // Global Cast Dialog trigger (header Cast button)
  castDialogOpen: boolean;
  setCastDialogOpen: (open: boolean) => void;

  // Toasts
  toasts: ToastMessage[];
  showToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export const PlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isHydrated, setIsHydrated] = useState(false);
  const [launchStage, setLaunchStage] = useState<LaunchStage>('splash');
  const [route, setRoute] = useState<AppRoute>('home');
  const [pendingFolderId, setPendingFolderId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [history, setHistory] = useState<PlaybackHistoryItem[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [subtitles, setSubtitles] = useState<SubtitleTrack[]>([]);
  const [trash, setTrash] = useState<TrashItem[]>([]);
  const [streamHistory, setStreamHistory] = useState<StreamHistoryItem[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [storageEstimate, setStorageEstimate] = useState({ usageBytes: 0, quotaBytes: 0 });

  const [vaultConfig, setVaultConfig] = useState<PrivateVaultConfig>(DEFAULT_VAULT_CONFIG);
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);
  const [privateVideos, setPrivateVideos] = useState<PrivateVideoMeta[]>([]);

  const [activeSession, setActiveSession] = useState<ActivePlaybackSession | null>(null);
  const [playerDisplayMode, setPlayerDisplayMode] = useState<'fullscreen' | 'floating' | 'closed'>('closed');
  const [shuffleEnabled, setShuffleEnabled] = useState(false);
  const [inspectedVideo, setInspectedVideo] = useState<VideoItem | null>(null);
  const [castDialogOpen, setCastDialogOpen] = useState(false);

  const [isScanning, setIsScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState({ current: 0, total: 0, label: '' });
  const currentDeviceInfo = useMemo(() => getCurrentDeviceInfo(), []);
  const [accountDevices, setAccountDevices] = useState<AccountDeviceSummary[]>([]);
  const [deviceDirectories, setDeviceDirectories] = useState<DeviceFolderLink[]>([]);
  const [needsDeviceReconnect, setNeedsDeviceReconnect] = useState(false);
  const [deviceScanStatus, setDeviceScanStatus] = useState<
    'idle' | 'scanning' | 'ready' | 'needs-permission' | 'needs-folder-link'
  >('idle');
  const [deviceLaunchPromptDismissed, setDeviceLaunchPromptDismissed] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [gmailAuthorizedNotice, setGmailAuthorizedNotice] = useState<{
    ok: boolean;
    email: string;
    accountReady?: boolean;
    error?: string;
  } | null>(null);

  const lastActivityRef = useRef<number>(Date.now());
  const videosRef = useRef<VideoItem[]>([]);
  const foldersRef = useRef<FolderItem[]>([]);
  const trashRef = useRef<TrashItem[]>([]);
  const profileRef = useRef<UserProfile>(DEFAULT_PROFILE);
  const shuffleHistoryRef = useRef<number[]>([]);
  const initialAutoSyncedRef = useRef(false);
  const launchPickerAttemptedRef = useRef(false);
  const gesturePickerAttemptedRef = useRef(false);
  const prevSignedInRef = useRef(false);
  const verificationCheckInFlightRef = useRef<Promise<{
    ok: boolean;
    verified: boolean;
    error?: string;
  }> | null>(null);
  const deviceSyncInFlightRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    videosRef.current = videos;
  }, [videos]);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    foldersRef.current = folders;
  }, [folders]);

  useEffect(() => {
    trashRef.current = trash;
  }, [trash]);

  const showToast = useCallback((text: string, tone: 'info' | 'success' | 'error' = 'info') => {
    const id = `toast-${crypto.randomUUID()}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const refreshStorageEstimate = useCallback(async () => {
    const est = await dbService.getStorageEstimate();
    setStorageEstimate(est);
  }, []);

  // Initial Hydration from IndexedDB
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [
          vids,
          flds,
          pls,
          hist,
          bms,
          subs,
          tr,
          sh,
          prefs,
          vCfg,
          pMeta,
          prof,
          est,
        ] = await Promise.all([
          dbService.getAllVideos(),
          dbService.getAllFolders(),
          dbService.getAllPlaylists(),
          dbService.getAllHistory(),
          dbService.getAllBookmarks(),
          dbService.getAllSubtitles(),
          dbService.getAllTrash(),
          dbService.getAllStreamHistory(),
          dbService.getPreferences(),
          dbService.getVaultConfig(),
          dbService.getAllPrivateMeta(),
          dbService.getUserProfile(),
          dbService.getStorageEstimate(),
        ]);

        if (!mounted) return;

        // Clean expired trash (>30 days)
        const now = Date.now();
        const validTrash: TrashItem[] = [];
        for (const item of tr) {
          if (item.expiresAt <= now) {
            await dbService.deleteTrashItem(item.id);
            await dbService.deleteVideoBlob(item.video.id);
            await dbService.deleteDeviceFileHandle(item.video.id);
          } else {
            validTrash.push(item);
          }
        }

        // Ensure default folders exist
        let initialFolders = flds;
        if (initialFolders.length === 0) {
          const defaults: FolderItem[] = [
            { id: 'folder-camera', name: 'Studio Reels', path: '/Device/Studio Reels', createdAt: now, isHidden: false, isExcluded: false },
            { id: 'folder-downloads', name: 'Downloads', path: '/Device/Downloads', createdAt: now, isHidden: false, isExcluded: false },
            { id: 'folder-movies', name: 'Cinema Clips', path: '/Device/Cinema Clips', createdAt: now, isHidden: false, isExcluded: false },
          ];
          for (const f of defaults) await dbService.saveFolder(f);
          initialFolders = defaults;
        }

        videosRef.current = vids;
        foldersRef.current = initialFolders;
        trashRef.current = validTrash;

        setVideos(vids);
        setFolders(initialFolders);
        setPlaylists(pls);
        setHistory(hist.sort((a, b) => b.playedAt - a.playedAt));
        setBookmarks(bms.sort((a, b) => a.timestamp - b.timestamp));
        setSubtitles(subs);
        setTrash(validTrash);
        setStreamHistory(sh.sort((a, b) => b.playedAt - a.playedAt));
        setPreferences(prefs);
        setVaultConfig(vCfg);
        setPrivateVideos(pMeta);
        setStorageEstimate(est);

        // Handle Firebase email verification callback links (?mode=verifyEmail&oobCode=...)
        let verifiedEmailFromLink: { ok: boolean; email: string; error?: string } | null = null;
        if (typeof window !== 'undefined' && window.location.search) {
          const params = new URLSearchParams(window.location.search);
          const mode = params.get('mode');
          const oobCode = params.get('oobCode');
          if (mode === 'verifyEmail' && oobCode) {
            const verifyRes = await verifyEmailWithOobCode(oobCode);
            const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
            window.history.replaceState({}, '', cleanUrl);
            verifiedEmailFromLink = {
              ok: verifyRes.ok,
              email: verifyRes.email || '',
              error: verifyRes.error,
            };
          }
        }

        // Restore persistent Firebase Auth session and Cloud Firestore profile
        try {
          const fbUser = await waitForInitialFirebaseUser();
          if (fbUser) {
            try {
              await reload(fbUser);
            } catch {
              // Offline fallback: retain last known verified state if network unavailable
            }

            if (verifiedEmailFromLink) {
              setGmailAuthorizedNotice({
                ok: verifiedEmailFromLink.ok,
                email: verifiedEmailFromLink.email || fbUser.email || '',
                accountReady: Boolean(verifiedEmailFromLink.ok && fbUser.emailVerified),
                error: verifiedEmailFromLink.error,
              });
            }

            if (!fbUser.emailVerified) {
              setPendingVerificationEmail((fbUser.email || '').toLowerCase() || null);
              setProfile(DEFAULT_PROFILE);
            } else {
              let resolvedProfile: UserProfile = {
                id: fbUser.uid,
                signedIn: true,
                name:
                  fbUser.displayName ||
                  prof.name ||
                  fbUser.email?.split('@')[0] ||
                  'VD Player User',
                email: (fbUser.email || prof.email || '').toLowerCase(),
                gmailVerified: true,
                createdAt: prof.createdAt || Date.now(),
                lastSyncedAt: prof.lastSyncedAt || null,
                plan: prof.plan === 'pro' ? 'pro' : 'free',
                activeSubscriptionSku: prof.activeSubscriptionSku,
              };

              try {
                const idToken = await fbUser.getIdToken(true);
                const sessionRes = await fetch('/api/auth/firebase-session', {
                  method: 'POST',
                  credentials: 'include',
                  headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'VDPlayer' },
                  body: JSON.stringify({
                    idToken,
                    displayName: fbUser.displayName || undefined,
                  }),
                });
                if (sessionRes.ok) {
                  const sData = (await sessionRes.json()) as {
                    token?: string;
                    user: {
                      id: string;
                      name: string;
                      email: string;
                      gmailVerified?: boolean;
                      createdAt: number;
                      lastSyncedAt: number | null;
                    };
                  };
                  setAuthToken(sData.token || null);
                  resolvedProfile = {
                    ...resolvedProfile,
                    id: sData.user.id,
                    name: sData.user.name,
                    email: sData.user.email,
                    createdAt: sData.user.createdAt,
                    lastSyncedAt: sData.user.lastSyncedAt,
                  };
                }
              } catch {
                // Keep offline Firebase Auth session active
              }

              try {
                const fsProfile = await upsertVerifiedUserProfileToFirestore({
                  uid: fbUser.uid,
                  name: resolvedProfile.name,
                  email: fbUser.email || resolvedProfile.email,
                  plan: resolvedProfile.plan,
                  activeSubscriptionSku: resolvedProfile.activeSubscriptionSku,
                });
                if (fsProfile) {
                  resolvedProfile = {
                    ...resolvedProfile,
                    name: fsProfile.name,
                    plan: fsProfile.plan,
                    activeSubscriptionSku: fsProfile.activeSubscriptionSku,
                    createdAt: fsProfile.createdAt,
                    lastSyncedAt: fsProfile.lastSyncedAt ?? resolvedProfile.lastSyncedAt,
                  };
                }
              } catch (fsErr) {
                console.error('Firestore profile hydration notice:', fsErr);
              }

              setPendingVerificationEmail(null);
              setProfile(resolvedProfile);
              await dbService.saveUserProfile(resolvedProfile);
            }
          } else {
            if (verifiedEmailFromLink) {
              setGmailAuthorizedNotice({
                ok: verifiedEmailFromLink.ok,
                email: verifiedEmailFromLink.email,
                accountReady: false,
                error: verifiedEmailFromLink.error,
              });
            }
            setPendingVerificationEmail(null);
            setProfile(DEFAULT_PROFILE);
          }
        } catch {
          setProfile(DEFAULT_PROFILE);
        }

        setIsHydrated(true);

        if (prefs.onboardingCompleted) {
          setRoute(prefs.defaultHomeRoute || 'home');
          window.setTimeout(() => {
            if (mounted) setLaunchStage('ready');
          }, 850);
        } else {
          window.setTimeout(() => {
            if (mounted) setLaunchStage('welcome');
          }, 1150);
        }
      } catch (err) {
        console.error('Failed to hydrate VD Player DB:', err);
        if (mounted) {
          setIsHydrated(true);
          setLaunchStage('welcome');
        }
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  // Keep Firebase Google Auth listener synchronized with in-memory token
  useEffect(() => {
    const unsubscribe = initGoogleAuth();
    return () => unsubscribe();
  }, []);

  // Theme & Accent Synchronization
  useEffect(() => {
    const applyTheme = () => {
      const root = document.documentElement;
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const useDark =
        preferences.theme === 'dark' || (preferences.theme === 'system' && prefersDark);
      root.classList.toggle('dark', useDark);
      root.style.setProperty('--vd-primary', preferences.accentColor || '#5145E5');
    };

    applyTheme();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', applyTheme);
    return () => mq.removeEventListener('change', applyTheme);
  }, [preferences.theme, preferences.accentColor]);

  // Auto-lock Private Vault
  useEffect(() => {
    if (!vaultUnlocked) return;
    const touch = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener('pointerdown', touch);
    window.addEventListener('keydown', touch);

    const interval = window.setInterval(() => {
      const mins = vaultConfig.autoLockMinutes || 5;
      if (Date.now() - lastActivityRef.current > mins * 60 * 1000) {
        setVaultUnlocked(false);
        setVaultKey(null);
        showToast('Private Folder auto-locked for security', 'info');
      }
    }, 15000);

    return () => {
      window.removeEventListener('pointerdown', touch);
      window.removeEventListener('keydown', touch);
      window.clearInterval(interval);
    };
  }, [vaultUnlocked, vaultConfig.autoLockMinutes, showToast]);

  const updatePreferences = useCallback(async (patch: Partial<UserPreferences>) => {
    setPreferences((prev) => {
      const next: UserPreferences = {
        ...prev,
        ...patch,
        subtitleStyle: patch.subtitleStyle
          ? { ...prev.subtitleStyle, ...patch.subtitleStyle }
          : prev.subtitleStyle,
        equalizer: patch.equalizer ? { ...prev.equalizer, ...patch.equalizer } : prev.equalizer,
      };
      dbService.savePreferences(next).catch(() => {});
      return next;
    });
  }, []);

  const updateProfile = useCallback(async (patch: Partial<UserProfile>) => {
    setProfile((prev) => {
      const next = { ...prev, ...patch };
      dbService.saveUserProfile(next).catch(() => {});
      return next;
    });
  }, []);


  const createFolder = useCallback(
    async (name: string): Promise<FolderItem> => {
      const clean = name.trim() || 'Untitled Folder';
      const existing = folders.find((f) => f.name.toLowerCase() === clean.toLowerCase());
      if (existing) return existing;
      const folder: FolderItem = {
        id: `folder-${crypto.randomUUID()}`,
        name: clean,
        path: `/Device/${clean}`,
        createdAt: Date.now(),
        isHidden: false,
        isExcluded: false,
      };
      await dbService.saveFolder(folder);
      setFolders((prev) => [...prev, folder]);
      return folder;
    },
    [folders]
  );

  const indexDirectoryHandle = useCallback(
    async (
      dirEntry: {
        id: string;
        name: string;
        handle: FileSystemDirectoryHandle;
        linkedAt: number;
        lastSyncedAt: number;
      },
      showNotice = false
    ): Promise<{ totalFound: number; addedCount: number }> => {
      setIsScanning(true);
      setScanStatus({ current: 0, total: 0, label: `Reading ${dirEntry.name}...` });

      try {
        const { videos: discovered, subtitles: discoveredSubs } =
          await collectDeviceMediaFromDirectory(dirEntry.handle);

        const folderCache = new Map<string, FolderItem>();
        foldersRef.current.forEach((f) => folderCache.set(f.name.toLowerCase(), f));

        const existingByRelKey = new Map<string, VideoItem>();
        videosRef.current.forEach((v) => {
          if (v.relativeKey) existingByRelKey.set(v.relativeKey, v);
        });

        const trashedRelKeys = new Set(
          trashRef.current
            .map((t) => t.video.relativeKey)
            .filter((k): k is string => Boolean(k))
        );

        const seenRelKeys = new Set<string>();
        const newlyCreated: VideoItem[] = [];
        const newFolders: FolderItem[] = [];
        const newSubs: SubtitleTrack[] = [];

        for (let i = 0; i < discovered.length; i++) {
          const entry = discovered[i];
          setScanStatus({ current: i + 1, total: discovered.length, label: entry.file.name });

          const folderDisplayName = entry.folderName || dirEntry.name || 'Device Videos';
          let folder = folderCache.get(folderDisplayName.toLowerCase());
          if (!folder) {
            folder = {
              id: `folder-${crypto.randomUUID()}`,
              name: folderDisplayName,
              path: `/Device/${folderDisplayName}`,
              createdAt: Date.now(),
              isHidden: false,
              isExcluded: false,
            };
            await dbService.saveFolder(folder);
            folderCache.set(folderDisplayName.toLowerCase(), folder);
            newFolders.push(folder);
          }

          if (folder.isExcluded) continue;

          const relKey = `${dirEntry.id}::${entry.relativePath}`;
          seenRelKeys.add(relKey);

          if (trashedRelKeys.has(relKey)) continue;

          const existing = existingByRelKey.get(relKey);
          if (existing) {
            await dbService.saveDeviceFileHandle(existing.id, entry.fileHandle);
            continue;
          }

          const item = await createVideoItemFromDeviceHandle(
            entry.file,
            folder.id,
            folder.name,
            relKey,
            'device-handle',
            {
              deviceId: currentDeviceInfo.deviceId,
              deviceName: currentDeviceInfo.deviceName,
            }
          );
          await dbService.saveDeviceFileHandle(item.id, entry.fileHandle);
          await dbService.saveVideo(item);
          newlyCreated.push(item);

          const stem = entry.file.name.replace(/\.[^/.]+$/, '').toLowerCase();
          const matchingSubs = discoveredSubs.filter((sf) => sf.stemLower === stem);
          for (const sf of matchingSubs) {
            const text = await sf.file.text();
            const parsed = parseSubtitleContent(text, sf.file.name);
            if (parsed.cues.length > 0) {
              const track: SubtitleTrack = {
                id: `sub-${crypto.randomUUID()}`,
                videoId: item.id,
                label: sf.file.name,
                language: 'und',
                format: parsed.format,
                cues: parsed.cues,
              };
              await dbService.saveSubtitleTrack(track);
              newSubs.push(track);
            }
          }
        }

        // Remove stale entries removed from the linked folder on disk
        const removedIds = new Set<string>();
        if (discovered.length < 1200) {
          for (const v of videosRef.current) {
            if (
              v.sourceType === 'device-handle' &&
              v.relativeKey?.startsWith(`${dirEntry.id}::`) &&
              !seenRelKeys.has(v.relativeKey)
            ) {
              removedIds.add(v.id);
              await dbService.deleteVideoMeta(v.id);
              await dbService.deleteDeviceFileHandle(v.id);
            }
          }
        }

        if (newFolders.length > 0) {
          setFolders((prev) => [...prev, ...newFolders]);
        }
        if (newlyCreated.length > 0 || removedIds.size > 0) {
          setVideos((prev) => [
            ...newlyCreated,
            ...prev.filter((v) => !removedIds.has(v.id)),
          ]);
        }
        if (newSubs.length > 0) {
          setSubtitles((prev) => [...prev, ...newSubs]);
        }

        const updatedDir = { ...dirEntry, lastSyncedAt: Date.now() };
        await dbService.saveDeviceDirectory(updatedDir);
        await refreshStorageEstimate();

        if (showNotice) {
          if (discovered.length === 0) {
            showToast(`No video files found inside "${dirEntry.name}"`, 'info');
          } else {
            showToast(
              `Listed ${discovered.length} video${discovered.length === 1 ? '' : 's'} from "${dirEntry.name}"${newlyCreated.length > 0 ? ` (${newlyCreated.length} new)` : ''}`,
              'success'
            );
          }
        }

        return { totalFound: discovered.length, addedCount: newlyCreated.length };
      } finally {
        setIsScanning(false);
        setScanStatus({ current: 0, total: 0, label: '' });
      }
    },
    [refreshStorageEstimate, showToast]
  );

  const syncAllDeviceDirectories = useCallback(
    async (
      requestPermissions = false
    ): Promise<{ syncedCount: number; addedCount: number; needsReconnect: boolean }> => {
      try {
        const entries = await dbService.getAllDeviceDirectories();
        if (entries.length === 0) {
          setDeviceDirectories([]);
          setNeedsDeviceReconnect(false);
          setDeviceScanStatus('needs-folder-link');
          return { syncedCount: 0, addedCount: 0, needsReconnect: false };
        }

        setDeviceScanStatus('scanning');
        const links: DeviceFolderLink[] = [];
        let syncedCount = 0;
        let addedCount = 0;

        for (const entry of entries) {
          let perm = await queryDirectoryReadPermission(entry.handle);
          if (perm !== 'granted' && requestPermissions) {
            perm = await requestDirectoryReadPermission(entry.handle);
          }

          const mappedPerm: 'granted' | 'prompt' = perm === 'granted' ? 'granted' : 'prompt';
          if (mappedPerm === 'granted') {
            const res = await indexDirectoryHandle(entry, false);
            syncedCount += res.totalFound;
            addedCount += res.addedCount;
            links.push({
              id: entry.id,
              name: entry.name,
              linkedAt: entry.linkedAt,
              lastSyncedAt: Date.now(),
              permission: 'granted',
            });
          } else {
            links.push({
              id: entry.id,
              name: entry.name,
              linkedAt: entry.linkedAt,
              lastSyncedAt: entry.lastSyncedAt,
              permission: 'prompt',
            });
          }
        }

        const needsReconnect = links.some((l) => l.permission !== 'granted');
        setDeviceDirectories(links);
        setNeedsDeviceReconnect(needsReconnect);
        setDeviceScanStatus(needsReconnect ? 'needs-permission' : 'ready');
        return { syncedCount, addedCount, needsReconnect };
      } catch (err) {
        console.error('Device directory sync failed:', err);
        setDeviceScanStatus('needs-permission');
        return { syncedCount: 0, addedCount: 0, needsReconnect: false };
      }
    },
    [indexDirectoryHandle]
  );

  const linkDirectoryHandle = useCallback(
    async (handle: FileSystemDirectoryHandle, showNotice = true): Promise<number> => {
      const existingDirs = await dbService.getAllDeviceDirectories();
      let matchedId: string | null = null;
      let existingLinkedAt = Date.now();
      for (const d of existingDirs) {
        try {
          const same = await d.handle.isSameEntry(handle);
          if (same) {
            matchedId = d.id;
            existingLinkedAt = d.linkedAt;
            break;
          }
        } catch {
          // ignore cross-handle error
        }
      }

      const dirEntry = {
        id: matchedId || `dir-${crypto.randomUUID()}`,
        name: handle.name || 'Device Videos',
        handle,
        linkedAt: existingLinkedAt,
        lastSyncedAt: Date.now(),
      };
      await dbService.saveDeviceDirectory(dirEntry);

      const { totalFound } = await indexDirectoryHandle(dirEntry, showNotice);
      await syncAllDeviceDirectories(false);
      setDeviceLaunchPromptDismissed(false);
      return totalFound;
    },
    [indexDirectoryHandle, syncAllDeviceDirectories]
  );

  const connectDeviceFolder = useCallback(async (): Promise<{
    ok: boolean;
    cancelled?: boolean;
    fallbackNeeded?: boolean;
    count?: number;
  }> => {
    const picked = await pickDeviceVideoDirectory();
    if (picked.cancelled) {
      return { ok: false, cancelled: true };
    }
    if (picked.needsUserGesture || picked.fallbackNeeded || !picked.handle) {
      return { ok: false, fallbackNeeded: true };
    }

    let perm = await queryDirectoryReadPermission(picked.handle);
    if (perm !== 'granted') {
      perm = await requestDirectoryReadPermission(picked.handle);
    }
    if (perm !== 'granted') {
      showToast('Folder read permission was not granted', 'error');
      return { ok: false };
    }

    const totalFound = await linkDirectoryHandle(picked.handle, true);
    return { ok: true, count: totalFound };
  }, [linkDirectoryHandle, showToast]);

  const dismissDeviceLaunchPrompt = useCallback(() => {
    setDeviceLaunchPromptDismissed(true);
  }, []);

  const reconnectDeviceDirectories = useCallback(async (): Promise<number> => {
    const res = await syncAllDeviceDirectories(true);
    if (res.syncedCount > 0) {
      showToast(
        `Device videos refreshed — ${res.syncedCount} video${res.syncedCount === 1 ? '' : 's'} ready`,
        'success'
      );
    } else if (!res.needsReconnect) {
      showToast('Device folders are up to date', 'info');
    } else {
      showToast('Please allow folder access when prompted to list device videos', 'info');
    }
    return res.syncedCount;
  }, [syncAllDeviceDirectories, showToast]);

  const unlinkDeviceDirectory = useCallback(
    async (dirId: string) => {
      await dbService.deleteDeviceDirectory(dirId);
      const removed = videosRef.current.filter(
        (v) => v.sourceType === 'device-handle' && v.relativeKey?.startsWith(`${dirId}::`)
      );
      for (const v of removed) {
        await dbService.deleteVideoMeta(v.id);
        await dbService.deleteDeviceFileHandle(v.id);
      }
      setVideos((prev) =>
        prev.filter(
          (v) => !(v.sourceType === 'device-handle' && v.relativeKey?.startsWith(`${dirId}::`))
        )
      );
      setDeviceDirectories((prev) => {
        const next = prev.filter((d) => d.id !== dirId);
        const stillNeedsReconnect = next.some((d) => d.permission !== 'granted');
        setNeedsDeviceReconnect(stillNeedsReconnect);
        setDeviceScanStatus(
          next.length === 0 ? 'needs-folder-link' : stillNeedsReconnect ? 'needs-permission' : 'ready'
        );
        return next;
      });
      await refreshStorageEstimate();
      showToast('Device folder unlinked from library', 'info');
    },
    [refreshStorageEstimate, showToast]
  );

  const indexOpfsStorage = useCallback(async (): Promise<number> => {
    try {
      const { videos: discovered, subtitles: discoveredSubs } = await collectDeviceMediaFromOPFS();
      const folderCache = new Map<string, FolderItem>();
      foldersRef.current.forEach((f) => folderCache.set(f.name.toLowerCase(), f));

      const existingByRelKey = new Map<string, VideoItem>();
      videosRef.current.forEach((v) => {
        if (v.relativeKey) existingByRelKey.set(v.relativeKey, v);
      });

      const trashedRelKeys = new Set(
        trashRef.current
          .map((t) => t.video.relativeKey)
          .filter((k): k is string => Boolean(k))
      );

      const seenRelKeys = new Set<string>();
      const newlyCreated: VideoItem[] = [];
      const newFolders: FolderItem[] = [];
      const newSubs: SubtitleTrack[] = [];

      for (const entry of discovered) {
        const folderDisplayName = entry.folderName || 'Device Storage';
        let folder = folderCache.get(folderDisplayName.toLowerCase());
        if (!folder) {
          folder = {
            id: `folder-${crypto.randomUUID()}`,
            name: folderDisplayName,
            path: `/Device/${folderDisplayName}`,
            createdAt: Date.now(),
            isHidden: false,
            isExcluded: false,
          };
          await dbService.saveFolder(folder);
          folderCache.set(folderDisplayName.toLowerCase(), folder);
          newFolders.push(folder);
        }
        if (folder.isExcluded) continue;

        const relKey = `opfs::${entry.relativePath}`;
        seenRelKeys.add(relKey);
        if (trashedRelKeys.has(relKey) || existingByRelKey.has(relKey)) continue;

        const item = await createVideoItemFromDeviceHandle(
          entry.file,
          folder.id,
          folder.name,
          relKey,
          'device-opfs',
          {
            deviceId: currentDeviceInfo.deviceId,
            deviceName: currentDeviceInfo.deviceName,
          }
        );
        await dbService.saveVideo(item);
        newlyCreated.push(item);

        const stem = entry.file.name.replace(/\.[^/.]+$/, '').toLowerCase();
        const matchingSubs = discoveredSubs.filter((sf) => sf.stemLower === stem);
        for (const sf of matchingSubs) {
          const text = await sf.file.text();
          const parsed = parseSubtitleContent(text, sf.file.name);
          if (parsed.cues.length > 0) {
            const track: SubtitleTrack = {
              id: `sub-${crypto.randomUUID()}`,
              videoId: item.id,
              label: sf.file.name,
              language: 'und',
              format: parsed.format,
              cues: parsed.cues,
            };
            await dbService.saveSubtitleTrack(track);
            newSubs.push(track);
          }
        }
      }

      const removedIds = new Set<string>();
      if (discovered.length < 1200) {
        for (const v of videosRef.current) {
          if (v.sourceType === 'device-opfs' && v.relativeKey && !seenRelKeys.has(v.relativeKey)) {
            removedIds.add(v.id);
            await dbService.deleteVideoMeta(v.id);
          }
        }
      }

      if (newFolders.length > 0) setFolders((prev) => [...prev, ...newFolders]);
      if (newlyCreated.length > 0 || removedIds.size > 0) {
        setVideos((prev) => [
          ...newlyCreated,
          ...prev.filter((v) => !removedIds.has(v.id)),
        ]);
      }
      if (newSubs.length > 0) setSubtitles((prev) => [...prev, ...newSubs]);
      return discovered.length;
    } catch {
      return 0;
    }
  }, [currentDeviceInfo.deviceId, currentDeviceInfo.deviceName]);

  const syncAccountDeviceCatalogAndFetch = useCallback(async () => {
    const fbUser = firebaseAuth.currentUser;
    if (!fbUser || !fbUser.emailVerified) {
      setAccountDevices([]);
      return;
    }
    if (deviceSyncInFlightRef.current) {
      return deviceSyncInFlightRef.current;
    }
    const task = (async () => {
      try {
        const latestDeviceInfo = getCurrentDeviceInfo();
        await syncDeviceCatalogToFirestore({
          uid: fbUser.uid,
          deviceId: latestDeviceInfo.deviceId,
          deviceName: latestDeviceInfo.deviceName,
          platform: latestDeviceInfo.platform,
          isCreationDevice: latestDeviceInfo.isCreationDevice,
          videos: videosRef.current,
        });

        const { devices, remoteVideos } = await fetchAccountDevicesAndVideosFromFirestore(
          fbUser.uid,
          latestDeviceInfo.deviceId
        );
        setAccountDevices(devices);
        setVideos((prev) => {
          const localOnly = prev.filter((v) => v.sourceType !== 'remote-device');
          if (remoteVideos.length === 0) return localOnly;
          return [...localOnly, ...remoteVideos];
        });
      } catch (err) {
        console.error('Device catalog sync notice:', err);
      } finally {
        deviceSyncInFlightRef.current = null;
      }
    })();
    deviceSyncInFlightRef.current = task;
    return task;
  }, []);

  const runAutomaticDeviceDiscovery = useCallback(
    async (options?: { fromUserGesture?: boolean; requestPermissions?: boolean }): Promise<number> => {
      const opfsCount = await indexOpfsStorage();
      const dirRes = await syncAllDeviceDirectories(Boolean(options?.requestPermissions));

      if (
        options?.fromUserGesture &&
        !gesturePickerAttemptedRef.current &&
        !isEmbeddedCrossOriginFrame() &&
        isDirectoryPickerAvailable()
      ) {
        const existingDirs = await dbService.getAllDeviceDirectories();
        if (existingDirs.length === 0) {
          gesturePickerAttemptedRef.current = true;
          const picked = await pickDeviceVideoDirectory();
          if (picked.handle) {
            const perm = await queryDirectoryReadPermission(picked.handle);
            if (perm === 'granted' || (await requestDirectoryReadPermission(picked.handle)) === 'granted') {
              await linkDirectoryHandle(picked.handle, false);
            }
          }
        }
      }

      if (firebaseAuth.currentUser?.emailVerified) {
        await syncAccountDeviceCatalogAndFetch();
      }
      return opfsCount + dirRes.syncedCount;
    },
    [indexOpfsStorage, syncAllDeviceDirectories, linkDirectoryHandle, syncAccountDeviceCatalogAndFetch]
  );

  const completeOnboarding = useCallback(async () => {
    await updatePreferences({ onboardingCompleted: true });
    setLaunchStage('ready');
    void runAutomaticDeviceDiscovery({ fromUserGesture: true, requestPermissions: true });
  }, [updatePreferences, runAutomaticDeviceDiscovery]);

  // Automatically request access & list videos from OPFS + device folders on app launch
  useEffect(() => {
    if (!isHydrated) return;
    if (!initialAutoSyncedRef.current) {
      initialAutoSyncedRef.current = true;
      (async () => {
        await indexOpfsStorage();
        if (preferences.autoScanOnLaunch !== false) {
          await syncAllDeviceDirectories(true);
        } else {
          try {
            const entries = await dbService.getAllDeviceDirectories();
            if (entries.length === 0) {
              setDeviceDirectories([]);
              setNeedsDeviceReconnect(false);
              setDeviceScanStatus('needs-folder-link');
            } else {
              const links: DeviceFolderLink[] = [];
              for (const entry of entries) {
                const perm = await queryDirectoryReadPermission(entry.handle);
                links.push({
                  id: entry.id,
                  name: entry.name,
                  linkedAt: entry.linkedAt,
                  lastSyncedAt: entry.lastSyncedAt,
                  permission: perm === 'granted' ? 'granted' : 'prompt',
                });
              }
              const needsReconnect = links.some((l) => l.permission !== 'granted');
              setDeviceDirectories(links);
              setNeedsDeviceReconnect(needsReconnect);
              setDeviceScanStatus(needsReconnect ? 'needs-permission' : 'ready');
            }
          } catch {
            // ignore
          }
        }
        if (firebaseAuth.currentUser?.emailVerified) {
          await syncAccountDeviceCatalogAndFetch();
        }
      })();
    }
  }, [
    isHydrated,
    preferences.autoScanOnLaunch,
    indexOpfsStorage,
    syncAllDeviceDirectories,
    syncAccountDeviceCatalogAndFetch,
  ]);

  // Silently re-grant persisted folder handles on the first pointer/key interaction when needed
  useEffect(() => {
    if (!isHydrated || !needsDeviceReconnect) return;
    let handled = false;
    const handleFirstInteraction = () => {
      if (handled) return;
      handled = true;
      window.removeEventListener('pointerdown', handleFirstInteraction);
      window.removeEventListener('keydown', handleFirstInteraction);
      void syncAllDeviceDirectories(true).then(() => syncAccountDeviceCatalogAndFetch());
    };
    window.addEventListener('pointerdown', handleFirstInteraction, { once: true });
    window.addEventListener('keydown', handleFirstInteraction, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstInteraction);
      window.removeEventListener('keydown', handleFirstInteraction);
    };
  }, [isHydrated, needsDeviceReconnect, syncAllDeviceDirectories, syncAccountDeviceCatalogAndFetch]);

  // On ready launch with no linked device folders yet, attempt top-level File System Access API request once
  useEffect(() => {
    if (!isHydrated || launchStage !== 'ready' || launchPickerAttemptedRef.current) return;
    if (preferences.autoScanOnLaunch === false) return;
    launchPickerAttemptedRef.current = true;

    (async () => {
      const existing = await dbService.getAllDeviceDirectories();
      if (existing.length > 0 || isEmbeddedCrossOriginFrame()) return;

      const picked = await pickDeviceVideoDirectory();
      if (picked.handle) {
        const perm = await queryDirectoryReadPermission(picked.handle);
        if (perm === 'granted' || (await requestDirectoryReadPermission(picked.handle)) === 'granted') {
          await linkDirectoryHandle(picked.handle, true);
          if (firebaseAuth.currentUser?.emailVerified) {
            await syncAccountDeviceCatalogAndFetch();
          }
          return;
        }
      }
      setDeviceScanStatus('needs-folder-link');
    })();
  }, [
    isHydrated,
    launchStage,
    preferences.autoScanOnLaunch,
    linkDirectoryHandle,
    syncAccountDeviceCatalogAndFetch,
  ]);

  // Automatically scan device storage & sync registered device videos when signed in after launch
  useEffect(() => {
    if (!isHydrated) return;
    if (profile.signedIn && !prevSignedInRef.current) {
      prevSignedInRef.current = true;
      if (initialAutoSyncedRef.current) {
        void syncAccountDeviceCatalogAndFetch();
      } else {
        void runAutomaticDeviceDiscovery({ fromUserGesture: false, requestPermissions: false });
      }
    } else if (!profile.signedIn) {
      prevSignedInRef.current = false;
      setAccountDevices([]);
      setVideos((prev) => prev.filter((v) => v.sourceType !== 'remote-device'));
    }
  }, [isHydrated, profile.signedIn, runAutomaticDeviceDiscovery, syncAccountDeviceCatalogAndFetch]);

  // Auto-refresh device folders/OPFS silently when app regains focus
  useEffect(() => {
    if (!isHydrated || preferences.autoScanOnLaunch === false) return;
    const onFocus = () => {
      void indexOpfsStorage().then(() => syncAllDeviceDirectories(false));
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [isHydrated, preferences.autoScanOnLaunch, indexOpfsStorage, syncAllDeviceDirectories]);

  const importFiles = useCallback(
    async (files: FileList | File[], targetFolderName?: string): Promise<VideoItem[]> => {
      const fileArray = Array.from(files);
      const subtitleExtensions = new Set(['srt', 'vtt', 'ass', 'ssa', 'sub']);

      const mediaFiles = fileArray.filter((f) => {
        const ext = f.name.split('.').pop()?.toLowerCase() || '';
        return (
          f.type.startsWith('video/') ||
          f.type.startsWith('audio/') ||
          SUPPORTED_VIDEO_EXTENSIONS.has(ext) ||
          SUPPORTED_AUDIO_EXTENSIONS.has(ext)
        );
      });

      const subFiles = fileArray.filter((f) => {
        const ext = f.name.split('.').pop()?.toLowerCase() || '';
        return subtitleExtensions.has(ext);
      });

      if (mediaFiles.length === 0) {
        showToast('No supported video or music files found in selection', 'error');
        return [];
      }

      setIsScanning(true);
      const imported: VideoItem[] = [];
      const folderCache = new Map<string, FolderItem>();
      folders.forEach((f) => folderCache.set(f.name.toLowerCase(), f));

      try {
        for (let i = 0; i < mediaFiles.length; i++) {
          const file = mediaFiles[i];
          setScanStatus({ current: i + 1, total: mediaFiles.length, label: file.name });

          const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
          const derivedFolder =
            targetFolderName ||
            (relPath.includes('/') ? relPath.split('/')[0] : 'Imported Videos');

          let folder = folderCache.get(derivedFolder.toLowerCase());
          if (!folder) {
            folder = {
              id: `folder-${crypto.randomUUID()}`,
              name: derivedFolder,
              path: `/Device/${derivedFolder}`,
              createdAt: Date.now(),
              isHidden: false,
              isExcluded: false,
            };
            await dbService.saveFolder(folder);
            folderCache.set(derivedFolder.toLowerCase(), folder);
            setFolders((prev) => [...prev, folder!]);
          }

          if (folder.isExcluded) continue;

          const item = await createVideoItemFromFile(file, folder.id, folder.name, {
            deviceId: currentDeviceInfo.deviceId,
            deviceName: currentDeviceInfo.deviceName,
          });
          await dbService.saveVideoBlob(item.id, file);
          await dbService.saveVideo(item);
          imported.push(item);

          // Auto-match external subtitle with matching stem
          const stem = file.name.replace(/\.[^/.]+$/, '').toLowerCase();
          const matchingSubs = subFiles.filter(
            (sf) => sf.name.replace(/\.[^/.]+$/, '').toLowerCase() === stem
          );
          for (const sf of matchingSubs) {
            const text = await sf.text();
            const parsed = parseSubtitleContent(text, sf.name);
            const track: SubtitleTrack = {
              id: `sub-${crypto.randomUUID()}`,
              videoId: item.id,
              label: sf.name,
              language: 'und',
              format: parsed.format,
              cues: parsed.cues,
            };
            await dbService.saveSubtitleTrack(track);
            setSubtitles((prev) => [...prev, track]);
          }
        }

        setVideos((prev) => [...imported, ...prev]);
        await refreshStorageEstimate();
        showToast(
          `Imported ${imported.length} video${imported.length === 1 ? '' : 's'} into library`,
          'success'
        );
        return imported;
      } finally {
        setIsScanning(false);
        setScanStatus({ current: 0, total: 0, label: '' });
      }
    },
    [folders, refreshStorageEstimate, showToast]
  );

  const importStarterSamples = useCallback(async () => {
    setIsScanning(true);
    try {
      const existingIds = new Set(videos.map((v) => v.id));
      const { items } = await generateStarterSampleVideos((label, current, total) => {
        setScanStatus({ current, total, label });
      });

      const newVideos: VideoItem[] = [];
      const newSubs: SubtitleTrack[] = [];

      for (const entry of items) {
        if (existingIds.has(entry.video.id)) continue;
        await dbService.saveVideoBlob(entry.video.id, entry.blob);
        await dbService.saveVideo(entry.video);
        for (const sub of entry.subtitles) {
          await dbService.saveSubtitleTrack(sub);
          newSubs.push(sub);
        }
        newVideos.push(entry.video);
      }

      if (newVideos.length > 0) {
        setVideos((prev) => [...newVideos, ...prev]);
        setSubtitles((prev) => [...newSubs, ...prev]);
      }
      await refreshStorageEstimate();
      showToast(`Media scan complete — ${newVideos.length} starter HD clips ready`, 'success');
    } catch (err) {
      console.error('Starter sample generation failed:', err);
      showToast('Could not generate starter clips in this browser', 'error');
    } finally {
      setIsScanning(false);
      setScanStatus({ current: 0, total: 0, label: '' });
    }
  }, [videos, refreshStorageEstimate, showToast]);

  const releaseActiveSessionUrl = useCallback((session: ActivePlaybackSession | null) => {
    if (session && session.isObjectUrl && session.srcUrl.startsWith('blob:')) {
      URL.revokeObjectURL(session.srcUrl);
    }
  }, []);

  const toggleShuffle = useCallback(() => {
    setShuffleEnabled((prev) => {
      const next = !prev;
      if (!next) {
        shuffleHistoryRef.current = [];
      }
      return next;
    });
  }, []);

  const startSessionVideo = useCallback(
    async (
      video: VideoItem,
      queue: VideoItem[],
      queueIndex: number,
      forceRestart: boolean,
      preserveShuffleHistory: boolean,
      startAtSeconds?: number
    ) => {
      let srcUrl = video.streamUrl || '';
      let isObjectUrl = false;

      if (video.sourceType === 'remote-device') {
        showToast(
          `"${video.title}" is stored locally on ${video.deviceName || 'another account device'}. Open VD Player on that device to play it.`,
          'info'
        );
        return;
      }

      if (video.sourceType === 'device-opfs') {
        const relPath = video.relativeKey?.replace(/^opfs::/, '') || '';
        const opfsFile = relPath ? await getOpfsFileByRelativePath(relPath) : null;
        if (!opfsFile) {
          showToast('Video file is no longer present in device storage', 'error');
          return;
        }
        srcUrl = URL.createObjectURL(opfsFile);
        isObjectUrl = true;
      } else if (video.sourceType === 'device-handle') {
        const handle = await dbService.getDeviceFileHandle(video.id);
        if (!handle) {
          showToast('Device video handle missing.', 'error');
          return;
        }
        try {
          const permHandle = handle as unknown as {
            queryPermission?: (desc?: { mode?: 'read' }) => Promise<string>;
            requestPermission?: (desc?: { mode?: 'read' }) => Promise<string>;
          };
          let perm = permHandle.queryPermission
            ? await permHandle.queryPermission({ mode: 'read' })
            : 'granted';
          if (perm !== 'granted' && permHandle.requestPermission) {
            perm = await permHandle.requestPermission({ mode: 'read' });
          }
          if (perm !== 'granted') {
            showToast('Permission required to read this video from your device', 'error');
            return;
          }
          const file = await handle.getFile();
          srcUrl = URL.createObjectURL(file);
          isObjectUrl = true;
        } catch {
          showToast('Could not read video from device folder.', 'error');
          return;
        }
      } else if (video.sourceType !== 'stream') {
        const blob = await dbService.getVideoBlob(video.id);
        if (!blob) {
          showToast('Video file is unavailable in storage', 'error');
          return;
        }
        srcUrl = URL.createObjectURL(blob);
        isObjectUrl = true;
      }

      if (!preserveShuffleHistory) {
        shuffleHistoryRef.current = [];
      }

      const savedPos = video.playbackPosition || 0;
      const isNearCompleted = video.duration > 0 && savedPos >= video.duration * 0.96;
      const startPosition =
        startAtSeconds !== undefined
          ? Math.max(0, startAtSeconds)
          : forceRestart || !preferences.rememberPosition || isNearCompleted
            ? 0
            : savedPos;

      setActiveSession((prev) => {
        releaseActiveSessionUrl(prev);
        return {
          video,
          srcUrl,
          isObjectUrl,
          isPrivate: false,
          queue,
          queueIndex,
          startPosition,
        };
      });
      setPlayerDisplayMode('fullscreen');
    },
    [preferences.rememberPosition, releaseActiveSessionUrl, showToast]
  );

  const playVideo = useCallback(
    async (
      video: VideoItem,
      queue?: VideoItem[],
      forceRestart = false,
      startAtSeconds?: number
    ) => {
      const activeQueue = queue && queue.length > 0 ? queue : [video];
      const idx = Math.max(0, activeQueue.findIndex((v) => v.id === video.id));
      await startSessionVideo(video, activeQueue, idx, forceRestart, false, startAtSeconds);
    },
    [startSessionVideo]
  );

  const playStreamUrl = useCallback(
    async (url: string, title?: string) => {
      const cleanUrl = url.trim();
      const lower = cleanUrl.toLowerCase();
      const protocol: StreamHistoryItem['protocol'] = lower.includes('.m3u8')
        ? 'HLS'
        : lower.includes('.mpd')
          ? 'DASH'
          : lower.startsWith('https://')
            ? 'HTTPS'
            : lower.startsWith('http://')
              ? 'HTTP'
              : 'Progressive';

      const derivedTitle =
        title?.trim() ||
        cleanUrl.split('/').pop()?.split('?')[0] ||
        'Network Stream';

      const isAudioStream = isAudioMedia({ streamUrl: cleanUrl });
      const streamVideo: VideoItem = {
        id: `stream-${btoa(cleanUrl).slice(0, 16)}`,
        title: derivedTitle,
        fileName: derivedTitle,
        extension: protocol === 'HLS' ? 'M3U8' : protocol === 'DASH' ? 'MPD' : isAudioStream ? 'AUDIO' : 'STREAM',
        mimeType:
          protocol === 'HLS'
            ? 'application/vnd.apple.mpegurl'
            : protocol === 'DASH'
              ? 'application/dash+xml'
              : isAudioStream
                ? 'audio/mpeg'
                : 'video/mp4',
        sizeBytes: 0,
        duration: 0,
        width: 0,
        height: 0,
        folderId: 'folder-streams',
        folderName: 'Network Streams',
        thumbnailDataUrl: '',
        createdAt: Date.now(),
        modifiedAt: Date.now(),
        playbackPosition: 0,
        playCount: 1,
        isFavorite: false,
        sourceType: 'stream',
        streamUrl: cleanUrl,
        mediaType: isAudioStream ? 'audio' : 'video',
      };

      const existingDuplicates = streamHistory.filter((i) => i.url === cleanUrl);
      for (const dup of existingDuplicates) {
        await dbService.deleteStreamHistoryItem(dup.id);
      }

      const histItem: StreamHistoryItem = {
        id: `sh-${crypto.randomUUID()}`,
        url: cleanUrl,
        title: derivedTitle,
        protocol,
        playedAt: Date.now(),
      };
      await dbService.saveStreamHistory(histItem);
      setStreamHistory((prev) => [histItem, ...prev.filter((i) => i.url !== cleanUrl)].slice(0, 30));

      shuffleHistoryRef.current = [];
      setActiveSession((prev) => {
        releaseActiveSessionUrl(prev);
        return {
          video: streamVideo,
          srcUrl: cleanUrl,
          isObjectUrl: false,
          isPrivate: false,
          queue: [streamVideo],
          queueIndex: 0,
          startPosition: 0,
        };
      });
      setPlayerDisplayMode('fullscreen');
    },
    [releaseActiveSessionUrl, streamHistory]
  );

  const playNextInQueue = useCallback(
    async (options?: { allowWrap?: boolean }) => {
      if (!activeSession || activeSession.queue.length === 0) return;
      const len = activeSession.queue.length;
      if (len === 1) {
        if (options?.allowWrap !== false) {
          await startSessionVideo(activeSession.queue[0], activeSession.queue, 0, true, true);
        }
        return;
      }

      let nextIdx: number;
      if (shuffleEnabled) {
        const recentVisited = new Set(shuffleHistoryRef.current);
        recentVisited.add(activeSession.queueIndex);
        let candidates = activeSession.queue
          .map((_, idx) => idx)
          .filter((idx) => !recentVisited.has(idx));
        if (candidates.length === 0) {
          candidates = activeSession.queue
            .map((_, idx) => idx)
            .filter((idx) => idx !== activeSession.queueIndex);
        }
        nextIdx = candidates[Math.floor(Math.random() * candidates.length)];
      } else {
        const rawNext = activeSession.queueIndex + 1;
        if (rawNext >= len) {
          if (options?.allowWrap === false) return;
          nextIdx = 0;
        } else {
          nextIdx = rawNext;
        }
      }

      const nextVid = activeSession.queue[nextIdx];
      if (nextVid) {
        shuffleHistoryRef.current = [...shuffleHistoryRef.current.slice(-49), activeSession.queueIndex];
        await startSessionVideo(nextVid, activeSession.queue, nextIdx, true, true);
      }
    },
    [activeSession, shuffleEnabled, startSessionVideo]
  );

  const playPrevInQueue = useCallback(async () => {
    if (!activeSession || activeSession.queue.length === 0) return;
    const len = activeSession.queue.length;
    if (len === 1) {
      await startSessionVideo(activeSession.queue[0], activeSession.queue, 0, true, true);
      return;
    }

    let prevIdx: number;
    if (shuffleEnabled && shuffleHistoryRef.current.length > 0) {
      const nextHist = [...shuffleHistoryRef.current];
      const popped = nextHist.pop()!;
      shuffleHistoryRef.current = nextHist;
      prevIdx = popped >= 0 && popped < len ? popped : (activeSession.queueIndex - 1 + len) % len;
    } else {
      prevIdx = (activeSession.queueIndex - 1 + len) % len;
    }

    const prevVid = activeSession.queue[prevIdx];
    if (prevVid) {
      await startSessionVideo(prevVid, activeSession.queue, prevIdx, true, true);
    }
  }, [activeSession, shuffleEnabled, startSessionVideo]);

  const closePlayer = useCallback(() => {
    shuffleHistoryRef.current = [];
    setActiveSession((prev) => {
      releaseActiveSessionUrl(prev);
      return null;
    });
    setPlayerDisplayMode('closed');
  }, [releaseActiveSessionUrl]);

  const recordPlayStart = useCallback(async (video: VideoItem) => {
    const now = Date.now();
    if (video.sourceType !== 'stream') {
      setVideos((prev) =>
        prev.map((v) => {
          if (v.id !== video.id) return v;
          const updated = { ...v, lastPlayedAt: now, playCount: (v.playCount || 0) + 1 };
          dbService.saveVideo(updated).catch(() => {});
          return updated;
        })
      );
    }

    const histEntry: PlaybackHistoryItem = {
      id: video.id,
      videoId: video.id,
      title: video.title,
      thumbnailDataUrl: video.thumbnailDataUrl,
      duration: video.duration,
      position: video.playbackPosition || 0,
      playedAt: now,
      sourceType: video.sourceType,
      streamUrl: video.streamUrl,
    };
    await dbService.saveHistoryItem(histEntry);
    setHistory((prev) => [histEntry, ...prev.filter((h) => h.videoId !== video.id)].slice(0, 60));
  }, []);

  const updatePlaybackProgress = useCallback(
    async (videoId: string, position: number, duration: number) => {
      const safePos = Math.max(0, position);
      const safeDur = Math.max(0, duration);

      setVideos((prev) =>
        prev.map((v) => {
          if (v.id !== videoId) return v;
          const updated: VideoItem = {
            ...v,
            playbackPosition: safePos,
            duration: safeDur > 0 ? safeDur : v.duration,
            lastPlayedAt: Date.now(),
          };
          dbService.saveVideo(updated).catch(() => {});
          return updated;
        })
      );

      setHistory((prev) =>
        prev.map((h) => {
          if (h.videoId !== videoId) return h;
          const updated = {
            ...h,
            position: safePos,
            duration: safeDur > 0 ? safeDur : h.duration,
            playedAt: Date.now(),
          };
          dbService.saveHistoryItem(updated).catch(() => {});
          return updated;
        })
      );
    },
    []
  );

  // Video CRUD
  const toggleFavorite = useCallback(async (videoId: string) => {
    setVideos((prev) =>
      prev.map((v) => {
        if (v.id !== videoId) return v;
        const updated = { ...v, isFavorite: !v.isFavorite };
        dbService.saveVideo(updated).catch(() => {});
        return updated;
      })
    );
  }, []);

  const renameVideo = useCallback(
    async (videoId: string, newTitle: string) => {
      const clean = newTitle.trim();
      if (!clean) return;
      setVideos((prev) =>
        prev.map((v) => {
          if (v.id !== videoId) return v;
          const updated = { ...v, title: clean, modifiedAt: Date.now() };
          dbService.saveVideo(updated).catch(() => {});
          return updated;
        })
      );
      showToast('Video renamed', 'success');
    },
    [showToast]
  );

  const moveVideoToFolder = useCallback(
    async (videoId: string, folderId: string) => {
      const folder = folders.find((f) => f.id === folderId);
      if (!folder) return;
      setVideos((prev) =>
        prev.map((v) => {
          if (v.id !== videoId) return v;
          const updated = { ...v, folderId: folder.id, folderName: folder.name };
          dbService.saveVideo(updated).catch(() => {});
          return updated;
        })
      );
      showToast(`Moved to ${folder.name}`, 'success');
    },
    [folders, showToast]
  );

  const copyVideoToFolder = useCallback(
    async (videoId: string, folderId: string) => {
      const folder = folders.find((f) => f.id === folderId);
      const source = videos.find((v) => v.id === videoId);
      if (!folder || !source) return;

      let blob: Blob | undefined;
      if (source.sourceType === 'device-handle') {
        const handle = await dbService.getDeviceFileHandle(videoId);
        if (handle) blob = await handle.getFile();
      } else {
        blob = await dbService.getVideoBlob(videoId);
      }
      if (!blob) return;

      const copyId = `vid-${crypto.randomUUID()}`;
      const copy: VideoItem = {
        ...source,
        id: copyId,
        title: `${source.title} (Copy)`,
        folderId: folder.id,
        folderName: folder.name,
        createdAt: Date.now(),
        modifiedAt: Date.now(),
        playbackPosition: 0,
        playCount: 0,
        sourceType: 'local',
        relativeKey: undefined,
      };
      await dbService.saveVideoBlob(copyId, blob);
      await dbService.saveVideo(copy);
      setVideos((prev) => [copy, ...prev]);
      showToast(`Copied to ${folder.name}`, 'success');
    },
    [folders, videos, showToast]
  );

  const moveToTrash = useCallback(
    async (videoIds: string[]) => {
      const idSet = new Set(videoIds);
      const targets = videos.filter((v) => idSet.has(v.id));
      if (targets.length === 0) return;

      const now = Date.now();
      const thirtyDays = 30 * 24 * 60 * 60 * 1000;
      const newTrashItems: TrashItem[] = [];

      for (const vid of targets) {
        const tItem: TrashItem = {
          id: `trash-${vid.id}`,
          video: vid,
          deletedAt: now,
          expiresAt: now + thirtyDays,
        };
        await dbService.saveTrashItem(tItem);
        await dbService.deleteVideoMeta(vid.id);
        newTrashItems.push(tItem);
      }

      setVideos((prev) => prev.filter((v) => !idSet.has(v.id)));
      setTrash((prev) => [...newTrashItems, ...prev]);
      showToast(
        `Moved ${targets.length} video${targets.length === 1 ? '' : 's'} to Trash`,
        'info'
      );
    },
    [videos, showToast]
  );

  const restoreFromTrash = useCallback(
    async (trashIds: string[]) => {
      const idSet = new Set(trashIds);
      const items = trash.filter((t) => idSet.has(t.id));
      const restored: VideoItem[] = [];
      const recreatedFolders: FolderItem[] = [];
      const knownFolderIds = new Set(foldersRef.current.map((f) => f.id));

      for (const t of items) {
        if (!knownFolderIds.has(t.video.folderId) && t.video.folderId !== 'folder-streams') {
          const fallbackFolder: FolderItem = {
            id: t.video.folderId,
            name: t.video.folderName || 'Restored Videos',
            path: `/Device/${t.video.folderName || 'Restored Videos'}`,
            createdAt: Date.now(),
            isHidden: false,
            isExcluded: false,
          };
          await dbService.saveFolder(fallbackFolder);
          knownFolderIds.add(fallbackFolder.id);
          recreatedFolders.push(fallbackFolder);
        }
        await dbService.saveVideo(t.video);
        await dbService.deleteTrashItem(t.id);
        restored.push(t.video);
      }

      if (recreatedFolders.length > 0) {
        setFolders((prev) => [...prev, ...recreatedFolders]);
      }
      setTrash((prev) => prev.filter((t) => !idSet.has(t.id)));
      setVideos((prev) => [...restored, ...prev]);
      showToast(`Restored ${restored.length} video${restored.length === 1 ? '' : 's'}`, 'success');
    },
    [trash, showToast]
  );

  const cleanupVideoDependents = useCallback(
    async (deletedVideoIds: Set<string>) => {
      if (deletedVideoIds.size === 0) return;

      const staleBookmarks = bookmarks.filter((b) => deletedVideoIds.has(b.videoId));
      for (const bm of staleBookmarks) {
        await dbService.deleteBookmark(bm.id);
      }
      if (staleBookmarks.length > 0) {
        setBookmarks((prev) => prev.filter((b) => !deletedVideoIds.has(b.videoId)));
      }

      const staleSubs = subtitles.filter((s) => deletedVideoIds.has(s.videoId));
      for (const s of staleSubs) {
        await dbService.deleteSubtitleTrack(s.id);
      }
      if (staleSubs.length > 0) {
        setSubtitles((prev) => prev.filter((s) => !deletedVideoIds.has(s.videoId)));
      }

      setPlaylists((prev) =>
        prev.map((pl) => {
          const filtered = pl.videoIds.filter((id) => !deletedVideoIds.has(id));
          if (filtered.length === pl.videoIds.length) return pl;
          const updated = { ...pl, videoIds: filtered, updatedAt: Date.now() };
          dbService.savePlaylist(updated).catch(() => {});
          return updated;
        })
      );
    },
    [bookmarks, subtitles]
  );

  const permanentlyDeleteTrash = useCallback(
    async (trashIds: string[]) => {
      const idSet = new Set(trashIds);
      const items = trash.filter((t) => idSet.has(t.id));
      const deletedVideoIds = new Set<string>();
      for (const t of items) {
        deletedVideoIds.add(t.video.id);
        await dbService.deleteTrashItem(t.id);
        await dbService.deleteVideoBlob(t.video.id);
        await dbService.deleteDeviceFileHandle(t.video.id);
      }
      await cleanupVideoDependents(deletedVideoIds);
      setTrash((prev) => prev.filter((t) => !idSet.has(t.id)));
      await refreshStorageEstimate();
      showToast('Permanently deleted selected videos', 'info');
    },
    [trash, cleanupVideoDependents, refreshStorageEstimate, showToast]
  );

  const emptyTrash = useCallback(async () => {
    const deletedVideoIds = new Set<string>();
    for (const t of trash) {
      deletedVideoIds.add(t.video.id);
      await dbService.deleteVideoBlob(t.video.id);
      await dbService.deleteDeviceFileHandle(t.video.id);
    }
    await cleanupVideoDependents(deletedVideoIds);
    await dbService.clearTrash();
    setTrash([]);
    await refreshStorageEstimate();
    showToast('Trash emptied', 'info');
  }, [trash, cleanupVideoDependents, refreshStorageEstimate, showToast]);

  // Folders
  const renameFolder = useCallback(async (folderId: string, name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setFolders((prev) =>
      prev.map((f) => {
        if (f.id !== folderId) return f;
        const updated = { ...f, name: clean, path: `/Device/${clean}` };
        dbService.saveFolder(updated).catch(() => {});
        return updated;
      })
    );
    setVideos((prev) =>
      prev.map((v) => {
        if (v.folderId !== folderId) return v;
        const updated = { ...v, folderName: clean };
        dbService.saveVideo(updated).catch(() => {});
        return updated;
      })
    );
  }, []);

  const deleteFolder = useCallback(
    async (folderId: string) => {
      const folderVideos = videosRef.current.filter((v) => v.folderId === folderId);
      if (folderVideos.length > 0) {
        await moveToTrash(folderVideos.map((v) => v.id));
      }
      await dbService.deleteFolder(folderId);
      setFolders((prev) => prev.filter((f) => f.id !== folderId));
      showToast(
        folderVideos.length > 0
          ? `Folder deleted (${folderVideos.length} video${folderVideos.length === 1 ? '' : 's'} moved to Trash)`
          : 'Folder deleted',
        'info'
      );
    },
    [moveToTrash, showToast]
  );

  const toggleFolderHidden = useCallback(async (folderId: string) => {
    setFolders((prev) =>
      prev.map((f) => {
        if (f.id !== folderId) return f;
        const updated = { ...f, isHidden: !f.isHidden };
        dbService.saveFolder(updated).catch(() => {});
        return updated;
      })
    );
  }, []);

  const toggleFolderExcluded = useCallback(async (folderId: string) => {
    setFolders((prev) =>
      prev.map((f) => {
        if (f.id !== folderId) return f;
        const updated = { ...f, isExcluded: !f.isExcluded };
        dbService.saveFolder(updated).catch(() => {});
        return updated;
      })
    );
  }, []);

  // Playlists
  const createPlaylist = useCallback(
    async (name: string, videoIds: string[] = []): Promise<Playlist> => {
      const now = Date.now();
      const playlist: Playlist = {
        id: `pl-${crypto.randomUUID()}`,
        name: name.trim() || 'Untitled Playlist',
        videoIds: Array.from(new Set(videoIds)),
        createdAt: now,
        updatedAt: now,
      };
      await dbService.savePlaylist(playlist);
      setPlaylists((prev) => [playlist, ...prev]);
      showToast(`Playlist "${playlist.name}" created`, 'success');
      return playlist;
    },
    [showToast]
  );

  const renamePlaylist = useCallback(async (playlistId: string, name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setPlaylists((prev) =>
      prev.map((p) => {
        if (p.id !== playlistId) return p;
        const updated = { ...p, name: clean, updatedAt: Date.now() };
        dbService.savePlaylist(updated).catch(() => {});
        return updated;
      })
    );
  }, []);

  const deletePlaylist = useCallback(
    async (playlistId: string) => {
      await dbService.deletePlaylist(playlistId);
      setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
      showToast('Playlist deleted', 'info');
    },
    [showToast]
  );

  const addVideosToPlaylist = useCallback(
    async (playlistId: string, videoIds: string[]) => {
      setPlaylists((prev) =>
        prev.map((p) => {
          if (p.id !== playlistId) return p;
          const merged = Array.from(new Set([...p.videoIds, ...videoIds]));
          const updated = { ...p, videoIds: merged, updatedAt: Date.now() };
          dbService.savePlaylist(updated).catch(() => {});
          return updated;
        })
      );
      showToast('Added to playlist', 'success');
    },
    [showToast]
  );

  const removeVideoFromPlaylist = useCallback(async (playlistId: string, videoId: string) => {
    setPlaylists((prev) =>
      prev.map((p) => {
        if (p.id !== playlistId) return p;
        const updated = {
          ...p,
          videoIds: p.videoIds.filter((id) => id !== videoId),
          updatedAt: Date.now(),
        };
        dbService.savePlaylist(updated).catch(() => {});
        return updated;
      })
    );
  }, []);

  const reorderPlaylistVideo = useCallback(
    async (playlistId: string, fromIndex: number, toIndex: number) => {
      setPlaylists((prev) =>
        prev.map((p) => {
          if (p.id !== playlistId) return p;
          if (
            fromIndex < 0 ||
            toIndex < 0 ||
            fromIndex >= p.videoIds.length ||
            toIndex >= p.videoIds.length
          ) {
            return p;
          }
          const copy = [...p.videoIds];
          const [moved] = copy.splice(fromIndex, 1);
          copy.splice(toIndex, 0, moved);
          const updated = { ...p, videoIds: copy, updatedAt: Date.now() };
          dbService.savePlaylist(updated).catch(() => {});
          return updated;
        })
      );
    },
    []
  );

  // Bookmarks & Subtitles
  const addBookmark = useCallback(
    async (videoId: string, timestamp: number, label: string) => {
      const bm: BookmarkItem = {
        id: `bm-${crypto.randomUUID()}`,
        videoId,
        timestamp,
        label: label.trim() || 'Scene Bookmark',
        createdAt: Date.now(),
      };
      await dbService.saveBookmark(bm);
      setBookmarks((prev) => [...prev, bm].sort((a, b) => a.timestamp - b.timestamp));
      showToast('Bookmark saved', 'success');
    },
    [showToast]
  );

  const deleteBookmark = useCallback(async (bookmarkId: string) => {
    await dbService.deleteBookmark(bookmarkId);
    setBookmarks((prev) => prev.filter((b) => b.id !== bookmarkId));
  }, []);

  const addSubtitleTrackFromFile = useCallback(
    async (videoId: string, file: File): Promise<SubtitleTrack | null> => {
      try {
        const text = await file.text();
        const parsed = parseSubtitleContent(text, file.name);
        if (parsed.cues.length === 0) {
          showToast('No valid subtitle cues found in file', 'error');
          return null;
        }
        const track: SubtitleTrack = {
          id: `sub-${crypto.randomUUID()}`,
          videoId,
          label: file.name,
          language: 'custom',
          format: parsed.format,
          cues: parsed.cues,
        };
        await dbService.saveSubtitleTrack(track);
        setSubtitles((prev) => [...prev, track]);
        showToast(`Loaded subtitle: ${file.name} (${parsed.cues.length} cues)`, 'success');
        return track;
      } catch {
        showToast('Failed to read subtitle file', 'error');
        return null;
      }
    },
    [showToast]
  );

  const saveSubtitleTrack = useCallback(async (track: SubtitleTrack) => {
    await dbService.saveSubtitleTrack(track);
    setSubtitles((prev) => {
      const exists = prev.some((t) => t.id === track.id);
      return exists ? prev.map((t) => (t.id === track.id ? track : t)) : [...prev, track];
    });
  }, []);

  const deleteSubtitleTrack = useCallback(async (trackId: string) => {
    await dbService.deleteSubtitleTrack(trackId);
    setSubtitles((prev) => prev.filter((t) => t.id !== trackId));
  }, []);

  // History
  const removeHistoryItem = useCallback(async (id: string) => {
    await dbService.deleteHistoryItem(id);
    setHistory((prev) => prev.filter((h) => h.id !== id));
  }, []);

  const clearAllHistory = useCallback(async () => {
    await dbService.clearHistory();
    setHistory([]);
    showToast('Playback history cleared', 'info');
  }, [showToast]);

  const removeContinueWatching = useCallback(async (videoId: string) => {
    setVideos((prev) =>
      prev.map((v) => {
        if (v.id !== videoId) return v;
        const updated = { ...v, playbackPosition: 0 };
        dbService.saveVideo(updated).catch(() => {});
        return updated;
      })
    );
  }, []);

  const removeStreamHistoryItem = useCallback(async (id: string) => {
    await dbService.deleteStreamHistoryItem(id);
    setStreamHistory((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const clearStreamHistory = useCallback(async () => {
    await dbService.clearStreamHistory();
    setStreamHistory([]);
  }, []);

  // Private Vault Implementation (PBKDF2 + AES-GCM)
  const setupVaultPin = useCallback(async (pin: string): Promise<{ recoveryKey: string }> => {
    const salt = generateSaltBase64();
    const recoveryKey = generateRecoveryKey();
    const [pinHash, recoveryHash, masterKey, pinWrapKey, recWrapKey] = await Promise.all([
      hashSecret(pin, salt),
      hashSecret(recoveryKey, salt),
      generateVaultMasterKey(),
      deriveWrappingKey(pin, salt),
      deriveWrappingKey(recoveryKey, salt),
    ]);

    const [wrappedVaultKey, recoveryWrappedKey] = await Promise.all([
      wrapMasterKey(masterKey, pinWrapKey),
      wrapMasterKey(masterKey, recWrapKey),
    ]);

    const cfg: PrivateVaultConfig = {
      isConfigured: true,
      pinHash,
      salt,
      recoveryHash,
      wrappedVaultKey,
      recoveryWrappedKey,
      autoLockMinutes: 5,
      biometricEnabled: false,
    };

    await dbService.saveVaultConfig(cfg);
    setVaultConfig(cfg);
    setVaultKey(masterKey);
    setVaultUnlocked(true);
    lastActivityRef.current = Date.now();
    return { recoveryKey };
  }, []);

  const unlockVaultWithPin = useCallback(
    async (pin: string): Promise<boolean> => {
      if (!vaultConfig.isConfigured || !vaultConfig.wrappedVaultKey) return false;
      const candidateHash = await hashSecret(pin, vaultConfig.salt);
      if (candidateHash !== vaultConfig.pinHash) return false;

      const wrapKey = await deriveWrappingKey(pin, vaultConfig.salt);
      const masterKey = await unwrapMasterKey(vaultConfig.wrappedVaultKey, wrapKey);
      setVaultKey(masterKey);
      setVaultUnlocked(true);
      lastActivityRef.current = Date.now();
      return true;
    },
    [vaultConfig]
  );

  const unlockVaultWithRecovery = useCallback(
    async (recoveryKey: string, newPin: string): Promise<boolean> => {
      const normalized = recoveryKey.trim().toUpperCase();
      if (!vaultConfig.isConfigured || !vaultConfig.recoveryWrappedKey) return false;
      const recHash = await hashSecret(normalized, vaultConfig.salt);
      if (recHash !== vaultConfig.recoveryHash) return false;

      const recWrapKey = await deriveWrappingKey(normalized, vaultConfig.salt);
      const masterKey = await unwrapMasterKey(vaultConfig.recoveryWrappedKey, recWrapKey);

      const newPinHash = await hashSecret(newPin, vaultConfig.salt);
      const newPinWrapKey = await deriveWrappingKey(newPin, vaultConfig.salt);
      const newWrappedVaultKey = await wrapMasterKey(masterKey, newPinWrapKey);

      const updated: PrivateVaultConfig = {
        ...vaultConfig,
        pinHash: newPinHash,
        wrappedVaultKey: newWrappedVaultKey,
      };
      await dbService.saveVaultConfig(updated);
      setVaultConfig(updated);
      setVaultKey(masterKey);
      setVaultUnlocked(true);
      lastActivityRef.current = Date.now();
      return true;
    },
    [vaultConfig]
  );

  const changeVaultPin = useCallback(
    async (currentPin: string, newPin: string): Promise<boolean> => {
      if (!vaultConfig.isConfigured || !vaultConfig.wrappedVaultKey) return false;
      const candidateHash = await hashSecret(currentPin, vaultConfig.salt);
      if (candidateHash !== vaultConfig.pinHash) return false;

      const oldWrapKey = await deriveWrappingKey(currentPin, vaultConfig.salt);
      const masterKey = await unwrapMasterKey(vaultConfig.wrappedVaultKey, oldWrapKey);
      const newPinHash = await hashSecret(newPin, vaultConfig.salt);
      const newWrapKey = await deriveWrappingKey(newPin, vaultConfig.salt);
      const newWrapped = await wrapMasterKey(masterKey, newWrapKey);

      const updated = { ...vaultConfig, pinHash: newPinHash, wrappedVaultKey: newWrapped };
      await dbService.saveVaultConfig(updated);
      setVaultConfig(updated);
      return true;
    },
    [vaultConfig]
  );

  const lockVault = useCallback(() => {
    setVaultUnlocked(false);
    setVaultKey(null);
  }, []);

  const enableBiometricVault = useCallback(async (): Promise<boolean> => {
    if (!window.PublicKeyCredential) {
      showToast('WebAuthn biometrics not supported in this browser', 'error');
      return false;
    }
    if (!vaultKey) {
      showToast('Unlock Private Folder with PIN before linking Biometrics', 'error');
      return false;
    }
    try {
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const userId = crypto.getRandomValues(new Uint8Array(16));
      const cred = (await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: 'VD Player Vault' },
          user: { id: userId, name: 'vdplayer-vault', displayName: 'VD Player Vault' },
          pubKeyCredParams: [
            { alg: -7, type: 'public-key' },
            { alg: -257, type: 'public-key' },
          ],
          authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'required',
          },
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;

      if (!cred) return false;
      const credId = btoa(String.fromCharCode(...new Uint8Array(cred.rawId)));
      const bioWrapKey = await generateBiometricWrappingKey();
      await dbService.saveBiometricWrappingKey(bioWrapKey);
      const biometricWrappedKey = await wrapMasterKey(vaultKey, bioWrapKey);

      const updated: PrivateVaultConfig = {
        ...vaultConfig,
        biometricEnabled: true,
        biometricCredentialId: credId,
        biometricWrappedKey,
      };
      await dbService.saveVaultConfig(updated);
      setVaultConfig(updated);
      showToast('Biometric passkey linked — unlock directly with Touch/Face ID', 'success');
      return true;
    } catch {
      showToast('Biometric enrollment cancelled or unavailable on this device', 'error');
      return false;
    }
  }, [vaultKey, vaultConfig, showToast]);

  const disableBiometricVault = useCallback(async () => {
    await dbService.deleteBiometricWrappingKey();
    const updated: PrivateVaultConfig = {
      ...vaultConfig,
      biometricEnabled: false,
      biometricCredentialId: undefined,
      biometricWrappedKey: undefined,
    };
    await dbService.saveVaultConfig(updated);
    setVaultConfig(updated);
    showToast('Biometric passkey unlinked from Private Folder', 'info');
  }, [vaultConfig, showToast]);

  const unlockVaultWithBiometric = useCallback(async (): Promise<boolean> => {
    if (
      !window.PublicKeyCredential ||
      !vaultConfig.biometricCredentialId ||
      !vaultConfig.biometricWrappedKey
    ) {
      return false;
    }
    try {
      const bioWrapKey = await dbService.getBiometricWrappingKey();
      if (!bioWrapKey) return false;

      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const rawId = Uint8Array.from(atob(vaultConfig.biometricCredentialId), (c) => c.charCodeAt(0));
      const assertion = (await navigator.credentials.get({
        publicKey: {
          challenge,
          allowCredentials: [{ id: rawId, type: 'public-key' }],
          userVerification: 'required',
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;

      if (!assertion || !verifyWebAuthnAssertion(assertion, challenge)) {
        return false;
      }

      const masterKey = await unwrapMasterKey(vaultConfig.biometricWrappedKey, bioWrapKey);
      setVaultKey(masterKey);
      setVaultUnlocked(true);
      lastActivityRef.current = Date.now();
      return true;
    } catch {
      return false;
    }
  }, [vaultConfig.biometricCredentialId, vaultConfig.biometricWrappedKey]);

  const updateVaultAutoLock = useCallback(
    async (minutes: number) => {
      const updated: PrivateVaultConfig = {
        ...vaultConfig,
        autoLockMinutes: Math.max(1, minutes),
      };
      await dbService.saveVaultConfig(updated);
      setVaultConfig(updated);
      lastActivityRef.current = Date.now();
      showToast(`Private Folder auto-lock set to ${minutes}m`, 'info');
    },
    [vaultConfig, showToast]
  );

  const moveVideoToPrivate = useCallback(
    async (videoId: string) => {
      if (!vaultKey) {
        showToast('Unlock Private Folder first to encrypt videos', 'error');
        return;
      }
      const vid = videos.find((v) => v.id === videoId);
      if (!vid) return;

      let blob: Blob | undefined;
      if (vid.sourceType === 'remote-device') {
        showToast(
          `Move "${vid.title}" on ${vid.deviceName || 'its original device'} to encrypt it.`,
          'info'
        );
        return;
      }
      if (vid.sourceType === 'device-opfs') {
        const relPath = vid.relativeKey?.replace(/^opfs::/, '') || '';
        const opfsFile = relPath ? await getOpfsFileByRelativePath(relPath) : null;
        if (opfsFile) blob = opfsFile;
      } else if (vid.sourceType === 'device-handle') {
        const handle = await dbService.getDeviceFileHandle(videoId);
        if (handle) {
          blob = await handle.getFile();
        }
      } else {
        blob = await dbService.getVideoBlob(videoId);
      }
      if (!blob) {
        showToast('Video source could not be read for encryption', 'error');
        return;
      }

      const { ivBase64, encryptedBuffer } = await encryptBlob(blob, vaultKey);
      const privMeta: PrivateVideoMeta = {
        id: `priv-${crypto.randomUUID()}`,
        title: vid.title,
        fileName: vid.fileName,
        extension: vid.extension,
        mimeType: vid.mimeType,
        sizeBytes: vid.sizeBytes,
        duration: vid.duration,
        width: vid.width,
        height: vid.height,
        thumbnailDataUrl: vid.thumbnailDataUrl,
        encryptedIv: ivBase64,
        addedAt: Date.now(),
      };

      await dbService.savePrivateBlob(privMeta.id, encryptedBuffer);
      await dbService.savePrivateMeta(privMeta);
      await dbService.deleteVideoMeta(videoId);
      await dbService.deleteVideoBlob(videoId);
      await dbService.deleteDeviceFileHandle(videoId);

      setVideos((prev) => prev.filter((v) => v.id !== videoId));
      setPrivateVideos((prev) => [privMeta, ...prev]);
      showToast('Video encrypted with AES-GCM and moved to Private Folder', 'success');
    },
    [vaultKey, videos, showToast]
  );

  const importFilesToPrivate = useCallback(
    async (files: FileList | File[]) => {
      if (!vaultKey) {
        showToast('Unlock Private Folder first', 'error');
        return;
      }
      const arr = Array.from(files);
      let count = 0;
      for (const file of arr) {
        const tempMeta = await createVideoItemFromFile(file, 'private', 'Private Vault');
        const { ivBase64, encryptedBuffer } = await encryptBlob(file, vaultKey);
        const privMeta: PrivateVideoMeta = {
          id: `priv-${crypto.randomUUID()}`,
          title: tempMeta.title,
          fileName: tempMeta.fileName,
          extension: tempMeta.extension,
          mimeType: tempMeta.mimeType,
          sizeBytes: tempMeta.sizeBytes,
          duration: tempMeta.duration,
          width: tempMeta.width,
          height: tempMeta.height,
          thumbnailDataUrl: tempMeta.thumbnailDataUrl,
          encryptedIv: ivBase64,
          addedAt: Date.now(),
        };
        await dbService.savePrivateBlob(privMeta.id, encryptedBuffer);
        await dbService.savePrivateMeta(privMeta);
        setPrivateVideos((prev) => [privMeta, ...prev]);
        count++;
      }
      await refreshStorageEstimate();
      showToast(`Encrypted & imported ${count} private video${count === 1 ? '' : 's'}`, 'success');
    },
    [vaultKey, refreshStorageEstimate, showToast]
  );

  const restorePrivateVideo = useCallback(
    async (privateId: string) => {
      if (!vaultKey) return;
      const meta = privateVideos.find((p) => p.id === privateId);
      const encrypted = await dbService.getPrivateBlob(privateId);
      if (!meta || !encrypted) return;

      const decryptedBlob = await decryptBlob(encrypted, meta.encryptedIv, vaultKey, meta.mimeType);
      const targetFolder = folders[0] || {
        id: 'folder-downloads',
        name: 'Downloads',
      };
      const restored: VideoItem = {
        id: `vid-${crypto.randomUUID()}`,
        title: meta.title,
        fileName: meta.fileName,
        extension: meta.extension,
        mimeType: meta.mimeType,
        sizeBytes: meta.sizeBytes,
        duration: meta.duration,
        width: meta.width,
        height: meta.height,
        folderId: targetFolder.id,
        folderName: targetFolder.name,
        thumbnailDataUrl: meta.thumbnailDataUrl,
        createdAt: meta.addedAt,
        modifiedAt: Date.now(),
        playbackPosition: 0,
        playCount: 0,
        isFavorite: false,
        sourceType: 'local',
      };

      await dbService.saveVideoBlob(restored.id, decryptedBlob);
      await dbService.saveVideo(restored);
      await dbService.deletePrivateMeta(privateId);
      await dbService.deletePrivateBlob(privateId);

      setPrivateVideos((prev) => prev.filter((p) => p.id !== privateId));
      setVideos((prev) => [restored, ...prev]);
      showToast('Decrypted and restored to library', 'success');
    },
    [vaultKey, privateVideos, folders, showToast]
  );

  const renamePrivateVideo = useCallback(async (privateId: string, newTitle: string) => {
    const clean = newTitle.trim();
    if (!clean) return;
    setPrivateVideos((prev) =>
      prev.map((p) => {
        if (p.id !== privateId) return p;
        const updated = { ...p, title: clean };
        dbService.savePrivateMeta(updated).catch(() => {});
        return updated;
      })
    );
  }, []);

  const deletePrivateVideo = useCallback(
    async (privateId: string) => {
      await dbService.deletePrivateMeta(privateId);
      await dbService.deletePrivateBlob(privateId);
      setPrivateVideos((prev) => prev.filter((p) => p.id !== privateId));
      await refreshStorageEstimate();
      showToast('Private video permanently deleted', 'info');
    },
    [refreshStorageEstimate, showToast]
  );

  const wipePrivateVault = useCallback(async () => {
    await dbService.clearPrivateVaultData();
    setPrivateVideos([]);
    setVaultConfig(DEFAULT_VAULT_CONFIG);
    setVaultUnlocked(false);
    setVaultKey(null);
    await refreshStorageEstimate();
    showToast('Private Folder data erased', 'info');
  }, [refreshStorageEstimate, showToast]);

  const playPrivateVideo = useCallback(
    async (meta: PrivateVideoMeta) => {
      if (!vaultKey) {
        showToast('Vault is locked', 'error');
        return;
      }
      const encrypted = await dbService.getPrivateBlob(meta.id);
      if (!encrypted) {
        showToast('Encrypted media not found', 'error');
        return;
      }
      const decryptedBlob = await decryptBlob(encrypted, meta.encryptedIv, vaultKey, meta.mimeType);
      const srcUrl = URL.createObjectURL(decryptedBlob);

      const tempVideo: VideoItem = {
        id: meta.id,
        title: meta.title,
        fileName: meta.fileName,
        extension: meta.extension,
        mimeType: meta.mimeType,
        sizeBytes: meta.sizeBytes,
        duration: meta.duration,
        width: meta.width,
        height: meta.height,
        folderId: 'private',
        folderName: 'Private Vault',
        thumbnailDataUrl: meta.thumbnailDataUrl,
        createdAt: meta.addedAt,
        modifiedAt: meta.addedAt,
        playbackPosition: 0,
        playCount: 0,
        isFavorite: false,
        sourceType: 'local',
      };

      setActiveSession((prev) => {
        releaseActiveSessionUrl(prev);
        return {
          video: tempVideo,
          srcUrl,
          isObjectUrl: true,
          isPrivate: true,
          queue: [tempVideo],
          queueIndex: 0,
          startPosition: 0,
        };
      });
      setPlayerDisplayMode('fullscreen');
    },
    [vaultKey, releaseActiveSessionUrl, showToast]
  );

  const exportLibraryBackupJson = useCallback(() => {
    return JSON.stringify(
      {
        app: 'VD Player',
        exportedAt: new Date().toISOString(),
        playlists,
        bookmarks,
        favorites: videos.filter((v) => v.isFavorite).map((v) => ({ id: v.id, title: v.title })),
        history,
        preferences,
      },
      null,
      2
    );
  }, [playlists, bookmarks, videos, history, preferences]);

  const buildAuthHeaders = useCallback(
    (extra: Record<string, string> = {}): Record<string, string> => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'VDPlayer',
        ...extra,
      };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }
      return headers;
    },
    [authToken]
  );

  const exchangeFirebaseSession = useCallback(
    async (idToken: string, displayName?: string): Promise<{ ok: boolean; error?: string }> => {
      const fbUser = firebaseAuth.currentUser;
      let nextProfile: UserProfile = {
        id: fbUser?.uid || `fb-${Date.now()}`,
        signedIn: true,
        name:
          displayName?.trim() ||
          fbUser?.displayName ||
          fbUser?.email?.split('@')[0] ||
          'VD Player User',
        email: (fbUser?.email || '').toLowerCase(),
        gmailVerified: Boolean(fbUser?.emailVerified),
        createdAt: profileRef.current.createdAt || Date.now(),
        lastSyncedAt: profileRef.current.lastSyncedAt || null,
        plan: profileRef.current.plan === 'pro' ? 'pro' : 'free',
        activeSubscriptionSku: profileRef.current.activeSubscriptionSku,
      };

      try {
        const res = await fetch('/api/auth/firebase-session', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'VDPlayer' },
          body: JSON.stringify({ idToken, displayName }),
        });
        const isJson = res.headers.get('content-type')?.includes('application/json');
        if (isJson) {
          const data = await res.json();
          if (!res.ok) {
            return { ok: false, error: data.error || 'Could not establish verified session.' };
          }
          setAuthToken(data.token || null);
          nextProfile = {
            ...nextProfile,
            id: data.user.id,
            name: data.user.name,
            email: data.user.email,
            gmailVerified: Boolean(data.user.gmailVerified),
            createdAt: data.user.createdAt,
            lastSyncedAt: data.user.lastSyncedAt,
          };
        }
      } catch {
        // Static hosting (e.g. GitHub Pages) has no /api server; continue with Firebase Auth + Firestore
      }

      if (fbUser && fbUser.emailVerified) {
        try {
          const fsProfile = await upsertVerifiedUserProfileToFirestore({
            uid: fbUser.uid,
            name: displayName?.trim() || nextProfile.name,
            email: fbUser.email || nextProfile.email,
            plan: nextProfile.plan,
            activeSubscriptionSku: nextProfile.activeSubscriptionSku,
          });
          if (fsProfile) {
            nextProfile = {
              ...nextProfile,
              name: fsProfile.name,
              plan: fsProfile.plan,
              activeSubscriptionSku: fsProfile.activeSubscriptionSku,
              createdAt: fsProfile.createdAt,
              lastSyncedAt: fsProfile.lastSyncedAt ?? nextProfile.lastSyncedAt,
            };
          }
        } catch (fsErr) {
          console.error('Failed to sync profile to Cloud Firestore:', fsErr);
        }
      } else if (!nextProfile.email) {
        return { ok: false, error: 'Could not establish verified session.' };
      }

      setProfile(nextProfile);
      await dbService.saveUserProfile(nextProfile);
      setPendingVerificationEmail(null);
      return { ok: true };
    },
    []
  );

  const dismissGmailAuthorizedNotice = useCallback(() => {
    setGmailAuthorizedNotice(null);
  }, []);

  const signUp = useCallback(
    async (
      name: string,
      email: string,
      password: string
    ): Promise<{ ok: boolean; verificationSent?: boolean; error?: string; errorCode?: string }> => {
      setAuthBusy(true);
      try {
        markCurrentDeviceAsAccountCreationDevice();
        await registerWithEmailAndSendVerification(name, email, password);
        const cleanEmail = email.trim().toLowerCase();
        setPendingVerificationEmail(cleanEmail);
        void runAutomaticDeviceDiscovery({ fromUserGesture: false, requestPermissions: false });
        showToast(`Verification email sent to ${cleanEmail}`, 'success');
        return { ok: true, verificationSent: true };
      } catch (err) {
        return {
          ok: false,
          error: formatFirebaseAuthError(err),
          errorCode: getFirebaseErrorCode(err),
        };
      } finally {
        setAuthBusy(false);
      }
    },
    [runAutomaticDeviceDiscovery, showToast]
  );

  const resendVerificationEmail = useCallback(async () => {
    setAuthBusy(true);
    try {
      await resendFirebaseVerificationEmail();
      showToast('Verification email re-sent. Please check your inbox and spam folder.', 'success');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatFirebaseAuthError(err) };
    } finally {
      setAuthBusy(false);
    }
  }, [showToast]);

  const checkEmailVerificationStatus = useCallback(async () => {
    if (verificationCheckInFlightRef.current) {
      return verificationCheckInFlightRef.current;
    }
    const run = (async () => {
      setAuthBusy(true);
      try {
        const status = await checkFirebaseEmailVerified();
        if (!status.verified || !status.idToken) {
          return {
            ok: true,
            verified: false,
            error: 'Your email is not verified yet. Open the link in your inbox, then try again.',
          };
        }
        const sessionRes = await exchangeFirebaseSession(status.idToken, status.name);
        if (!sessionRes.ok) {
          return { ok: false, verified: false, error: sessionRes.error };
        }
        void runAutomaticDeviceDiscovery({ fromUserGesture: false, requestPermissions: true });
        setGmailAuthorizedNotice({ ok: true, email: status.email || '', accountReady: true });
        showToast('Gmail Authorized! Welcome to VD Player', 'success');
        return { ok: true, verified: true };
      } catch (err) {
        return { ok: false, verified: false, error: formatFirebaseAuthError(err) };
      } finally {
        setAuthBusy(false);
        verificationCheckInFlightRef.current = null;
      }
    })();
    verificationCheckInFlightRef.current = run;
    return run;
  }, [exchangeFirebaseSession, runAutomaticDeviceDiscovery, showToast]);

  // Automatically re-check verification status on focus, visibility change, and 5s interval
  useEffect(() => {
    if (!pendingVerificationEmail) return;
    let cancelled = false;
    let attempts = 0;

    const handleVerificationCheck = async () => {
      if (cancelled || verificationCheckInFlightRef.current || document.visibilityState === 'hidden') {
        return;
      }
      if (!firebaseAuth.currentUser) return;
      attempts += 1;
      try {
        const res = await checkEmailVerificationStatus();
        if (!res.ok && res.error?.toLowerCase().includes('too many')) {
          cancelled = true;
        }
      } catch (err) {
        if (getFirebaseErrorCode(err) === 'auth/too-many-requests') {
          cancelled = true;
        }
      }
    };

    const intervalId = window.setInterval(() => {
      if (attempts >= 60) {
        window.clearInterval(intervalId);
        return;
      }
      void handleVerificationCheck();
    }, 5000);

    window.addEventListener('focus', handleVerificationCheck);
    document.addEventListener('visibilitychange', handleVerificationCheck);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVerificationCheck);
      document.removeEventListener('visibilitychange', handleVerificationCheck);
    };
  }, [pendingVerificationEmail, checkEmailVerificationStatus]);

  const cancelPendingVerification = useCallback(async () => {
    setPendingVerificationEmail(null);
    await clearGoogleSession();
  }, []);

  const signIn = useCallback(
    async (
      email: string,
      password: string
    ): Promise<{ ok: boolean; verificationRequired?: boolean; error?: string; errorCode?: string }> => {
      setAuthBusy(true);
      try {
        const fbRes = await signInWithFirebaseEmail(email, password);
        if (!fbRes.emailVerified || !fbRes.idToken) {
          const cleanEmail = email.trim().toLowerCase();
          setPendingVerificationEmail(cleanEmail);
          return {
            ok: false,
            verificationRequired: true,
            error: 'Please verify your email address before signing in.',
          };
        }
        const sessionRes = await exchangeFirebaseSession(
          fbRes.idToken,
          fbRes.user.displayName || undefined
        );
        if (!sessionRes.ok) {
          return { ok: false, error: sessionRes.error };
        }
        void runAutomaticDeviceDiscovery({ fromUserGesture: false, requestPermissions: true });
        showToast(`Signed in as ${fbRes.user.displayName || email}`, 'success');
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: formatFirebaseAuthError(err),
          errorCode: getFirebaseErrorCode(err),
        };
      } finally {
        setAuthBusy(false);
      }
    },
    [exchangeFirebaseSession, runAutomaticDeviceDiscovery, showToast]
  );

  const signInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    try {
      const { user } = await authenticateWithGooglePopup();
      const idToken = await user.getIdToken(true);
      const sessionRes = await exchangeFirebaseSession(
        idToken,
        user.displayName || undefined
      );
      if (!sessionRes.ok) {
        return { ok: false, error: sessionRes.error };
      }
      void runAutomaticDeviceDiscovery({ fromUserGesture: false, requestPermissions: true });
      showToast(`Signed in as ${user.displayName || user.email || 'Google User'}`, 'success');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatFirebaseAuthError(err) };
    } finally {
      setAuthBusy(false);
    }
  }, [exchangeFirebaseSession, runAutomaticDeviceDiscovery, showToast]);

  const sendPasswordReset = useCallback(
    async (email: string): Promise<{ ok: boolean; error?: string }> => {
      setAuthBusy(true);
      try {
        await sendFirebasePasswordReset(email);
        showToast(`Password reset link sent to ${email.trim()}`, 'success');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: formatFirebaseAuthError(err) };
      } finally {
        setAuthBusy(false);
      }
    },
    [showToast]
  );

  const resetPasswordWithRecovery = useCallback(
    async (
      email: string,
      recoveryCode: string,
      newPassword: string
    ): Promise<{ ok: boolean; error?: string }> => {
      setAuthBusy(true);
      try {
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'VDPlayer' },
          body: JSON.stringify({ email, recoveryCode, newPassword }),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, error: data.error || 'Password reset failed.' };
        }
        setAuthToken(data.token || null);
        const nextProfile: UserProfile = {
          id: data.user.id,
          signedIn: true,
          name: data.user.name,
          email: data.user.email,
          createdAt: data.user.createdAt,
          lastSyncedAt: data.user.lastSyncedAt,
          plan: 'free',
        };
        setProfile(nextProfile);
        await dbService.saveUserProfile(nextProfile);
        showToast('Password updated and signed in', 'success');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error resetting password.' };
      } finally {
        setAuthBusy(false);
      }
    },
    [showToast]
  );

  const changeAccountPassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<{ ok: boolean; error?: string }> => {
      setAuthBusy(true);
      try {
        if (firebaseAuth.currentUser) {
          await changeFirebasePassword(currentPassword, newPassword);
          showToast('Account password changed', 'success');
          return { ok: true };
        }
        const res = await fetch('/api/auth/change-password', {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(),
          body: JSON.stringify({ currentPassword, newPassword }),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, error: data.error || 'Failed to change password.' };
        }
        showToast('Account password changed', 'success');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: formatFirebaseAuthError(err) };
      } finally {
        setAuthBusy(false);
      }
    },
    [buildAuthHeaders, showToast]
  );

  const updateAccountName = useCallback(
    async (newName: string): Promise<{ ok: boolean; error?: string }> => {
      const cleanName = newName.trim();
      if (cleanName.length < 2 || cleanName.length > 80) {
        return { ok: false, error: 'Display name must be between 2 and 80 characters.' };
      }
      setAuthBusy(true);
      try {
        let updatedViaFirebase = false;
        if (firebaseAuth.currentUser) {
          await updateFirebaseDisplayName(cleanName);
          await updateFirestoreProfileName(firebaseAuth.currentUser.uid, cleanName);
          updatedViaFirebase = true;
        }
        let resolvedName = cleanName;
        try {
          const res = await fetch('/api/account/profile', {
            method: 'PATCH',
            credentials: 'include',
            headers: buildAuthHeaders(),
            body: JSON.stringify({ name: cleanName }),
          });
          const isJson = res.headers.get('content-type')?.includes('application/json');
          if (isJson) {
            const data = await res.json();
            if (!res.ok && !updatedViaFirebase) {
              return { ok: false, error: data.error || 'Could not update display name.' };
            }
            if (res.ok && data.user?.name) {
              resolvedName = data.user.name;
            }
          } else if (!updatedViaFirebase) {
            return { ok: false, error: 'Could not update display name.' };
          }
        } catch {
          if (!updatedViaFirebase) {
            return { ok: false, error: 'Could not update display name.' };
          }
        }
        const nextProfile: UserProfile = {
          ...profileRef.current,
          name: resolvedName,
        };
        setProfile(nextProfile);
        await dbService.saveUserProfile(nextProfile);
        showToast('Display name updated', 'success');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: formatFirebaseAuthError(err) };
      } finally {
        setAuthBusy(false);
      }
    },
    [buildAuthHeaders, showToast]
  );

  const verifyPlayEntitlements = useCallback(async (): Promise<{
    supported: boolean;
    activeSku?: string;
  }> => {
    const res = await listActivePlayPurchases();
    if (!res.supported) {
      return { supported: false };
    }
    const firstPurchase = res.purchases[0];
    if (firstPurchase) {
      const nextProfile: UserProfile = {
        ...profileRef.current,
        plan: 'pro',
        activeSubscriptionSku: firstPurchase.itemId,
      };
      setProfile(nextProfile);
      await dbService.saveUserProfile(nextProfile);
      if (firebaseAuth.currentUser?.emailVerified) {
        updateFirestoreProfilePlan(
          firebaseAuth.currentUser.uid,
          'pro',
          firstPurchase.itemId
        ).catch(() => {});
      }
      return { supported: true, activeSku: firstPurchase.itemId };
    }
    if (profileRef.current.plan === 'pro') {
      const downgraded: UserProfile = {
        ...profileRef.current,
        plan: 'free',
        activeSubscriptionSku: undefined,
      };
      setProfile(downgraded);
      await dbService.saveUserProfile(downgraded);
      if (firebaseAuth.currentUser?.emailVerified) {
        updateFirestoreProfilePlan(firebaseAuth.currentUser.uid, 'free').catch(() => {});
      }
    }
    return { supported: true };
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    verifyPlayEntitlements().catch(() => {});
  }, [isHydrated, verifyPlayEntitlements]);

  const signOut = useCallback(async () => {
    try {
      await fetch('/api/auth/signout', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(),
      });
    } catch {
      // ignore
    }
    setAuthToken(null);
    await clearGoogleSession();
    const signedOutProfile: UserProfile = {
      ...DEFAULT_PROFILE,
      plan: profileRef.current.plan,
      activeSubscriptionSku: profileRef.current.activeSubscriptionSku,
    };
    setProfile(signedOutProfile);
    await dbService.saveUserProfile(signedOutProfile);
    showToast('Signed out', 'info');
  }, [buildAuthHeaders, showToast]);

  const syncAccountData = useCallback(async () => {
    setAuthBusy(true);
    try {
      const favoriteIds = videos.filter((v) => v.isFavorite).map((v) => v.id);
      let syncedAt = Date.now();
      let backendSynced = false;
      try {
        const res = await fetch('/api/account/sync', {
          method: 'PUT',
          credentials: 'include',
          headers: buildAuthHeaders(),
          body: JSON.stringify({
            playlists,
            favoriteIds,
            history,
            bookmarks,
            streamHistory,
            preferences,
          }),
        });
        const isJson = res.headers.get('content-type')?.includes('application/json');
        if (isJson) {
          const data = await res.json();
          if (!res.ok) {
            showToast(data.error || 'Sync failed', 'error');
            return;
          }
          syncedAt = data.syncedAt || syncedAt;
          backendSynced = true;
        }
      } catch {
        // Static hosting fallback below
      }
      if (firebaseAuth.currentUser?.emailVerified) {
        await updateFirestoreLastSynced(firebaseAuth.currentUser.uid).catch(() => {});
        backendSynced = true;
      }
      if (!backendSynced) {
        showToast('Cloud sync endpoint unavailable on static hosting', 'error');
        return;
      }
      const nextProfile: UserProfile = {
        ...profile,
        lastSyncedAt: syncedAt,
      };
      setProfile(nextProfile);
      await dbService.saveUserProfile(nextProfile);
      showToast('Playlists, favorites, bookmarks & preferences synced', 'success');
    } catch {
      showToast('Network error syncing account data', 'error');
    } finally {
      setAuthBusy(false);
    }
  }, [videos, playlists, history, bookmarks, streamHistory, preferences, profile, buildAuthHeaders, showToast]);

  const restoreAccountData = useCallback(async () => {
    setAuthBusy(true);
    try {
      const res = await fetch('/api/account/sync', {
        credentials: 'include',
        headers: buildAuthHeaders(),
      });
      const isJson = res.headers.get('content-type')?.includes('application/json');
      if (!isJson) {
        showToast('No cloud backup endpoint available on static hosting', 'info');
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not load synced data', 'error');
        return;
      }
      if (!data.syncData) {
        showToast('No synced backup found on this account yet', 'info');
        return;
      }
      const sync = data.syncData as {
        playlists?: Playlist[];
        favoriteIds?: string[];
        history?: PlaybackHistoryItem[];
        bookmarks?: BookmarkItem[];
        streamHistory?: StreamHistoryItem[];
        preferences?: Partial<UserPreferences>;
      };
      if (Array.isArray(sync.playlists) && sync.playlists.length > 0) {
        for (const pl of sync.playlists) {
          await dbService.savePlaylist(pl);
        }
        setPlaylists((prev) => {
          const map = new Map(prev.map((p) => [p.id, p]));
          for (const pl of sync.playlists!) map.set(pl.id, pl);
          return Array.from(map.values());
        });
      }
      if (Array.isArray(sync.favoriteIds)) {
        const favSet = new Set(sync.favoriteIds);
        setVideos((prev) =>
          prev.map((v) => {
            if (!favSet.has(v.id) || v.isFavorite) return v;
            const updated = { ...v, isFavorite: true };
            dbService.saveVideo(updated).catch(() => {});
            return updated;
          })
        );
      }
      if (Array.isArray(sync.history) && sync.history.length > 0) {
        for (const h of sync.history) {
          await dbService.saveHistoryItem(h);
        }
        setHistory((prev) => {
          const map = new Map(prev.map((h) => [h.id, h]));
          for (const h of sync.history!) map.set(h.id, h);
          return Array.from(map.values())
            .sort((a, b) => b.playedAt - a.playedAt)
            .slice(0, 60);
        });
      }
      if (Array.isArray(sync.bookmarks) && sync.bookmarks.length > 0) {
        for (const bm of sync.bookmarks) {
          await dbService.saveBookmark(bm);
        }
        setBookmarks((prev) => {
          const map = new Map(prev.map((b) => [b.id, b]));
          for (const bm of sync.bookmarks!) map.set(bm.id, bm);
          return Array.from(map.values());
        });
      }
      if (Array.isArray(sync.streamHistory) && sync.streamHistory.length > 0) {
        for (const sh of sync.streamHistory) {
          await dbService.saveStreamHistory(sh);
        }
        setStreamHistory((prev) => {
          const map = new Map(prev.map((s) => [s.id, s]));
          for (const sh of sync.streamHistory!) map.set(sh.id, sh);
          return Array.from(map.values())
            .sort((a, b) => b.playedAt - a.playedAt)
            .slice(0, 30);
        });
      }
      if (sync.preferences) {
        await updatePreferences(sync.preferences);
      }
      showToast('Synced playlists, history, bookmarks & preferences restored', 'success');
    } catch {
      showToast('Network error restoring account backup', 'error');
    } finally {
      setAuthBusy(false);
    }
  }, [buildAuthHeaders, updatePreferences, showToast]);

  const deleteAccount = useCallback(
    async (password: string): Promise<{ ok: boolean; error?: string }> => {
      setAuthBusy(true);
      try {
        let idToken: string | undefined;
        let deletedViaFirebase = false;
        if (firebaseAuth.currentUser) {
          const delRes = await deleteFirebaseAccountWithPassword(password, async (uid) => {
            await deleteFirestoreUserProfile(uid);
          });
          idToken = delRes.idToken;
          deletedViaFirebase = true;
        }
        try {
          const res = await fetch('/api/account', {
            method: 'DELETE',
            credentials: 'include',
            headers: buildAuthHeaders(),
            body: JSON.stringify({ password, idToken }),
          });
          const isJson = res.headers.get('content-type')?.includes('application/json');
          if (isJson) {
            const data = await res.json();
            if (!res.ok && !deletedViaFirebase) {
              return { ok: false, error: data.error || 'Failed to delete account.' };
            }
          } else if (!deletedViaFirebase) {
            return { ok: false, error: 'Failed to delete account.' };
          }
        } catch {
          if (!deletedViaFirebase) {
            return { ok: false, error: 'Failed to delete account.' };
          }
        }
        setAuthToken(null);
        await clearGoogleSession();
        setProfile(DEFAULT_PROFILE);
        await dbService.saveUserProfile(DEFAULT_PROFILE);
        showToast('Account permanently deleted', 'info');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: formatFirebaseAuthError(err) };
      } finally {
        setAuthBusy(false);
      }
    },
    [buildAuthHeaders, showToast]
  );

  const value = useMemo<PlayerContextValue>(
    () => ({
      isHydrated,
      launchStage,
      setLaunchStage,
      route,
      setRoute,
      pendingFolderId,
      setPendingFolderId,
      searchQuery,
      setSearchQuery,
      videos,
      folders,
      playlists,
      history,
      bookmarks,
      subtitles,
      trash,
      streamHistory,
      preferences,
      profile,
      storageEstimate,
      vaultConfig,
      vaultUnlocked,
      privateVideos,
      setupVaultPin,
      unlockVaultWithPin,
      unlockVaultWithRecovery,
      changeVaultPin,
      lockVault,
      enableBiometricVault,
      disableBiometricVault,
      unlockVaultWithBiometric,
      updateVaultAutoLock,
      moveVideoToPrivate,
      importFilesToPrivate,
      restorePrivateVideo,
      renamePrivateVideo,
      deletePrivateVideo,
      wipePrivateVault,
      playPrivateVideo,
      activeSession,
      playerDisplayMode,
      setPlayerDisplayMode,
      shuffleEnabled,
      toggleShuffle,
      playVideo,
      playStreamUrl,
      playNextInQueue,
      playPrevInQueue,
      closePlayer,
      updatePlaybackProgress,
      recordPlayStart,
      isScanning,
      scanStatus,
      currentDeviceInfo,
      accountDevices,
      deviceDirectories,
      needsDeviceReconnect,
      deviceScanStatus,
      deviceLaunchPromptDismissed,
      dismissDeviceLaunchPrompt,
      runAutomaticDeviceDiscovery,
      connectDeviceFolder,
      reconnectDeviceDirectories,
      syncAllDeviceDirectories,
      unlinkDeviceDirectory,
      importFiles,
      importStarterSamples,
      refreshStorageEstimate,
      toggleFavorite,
      renameVideo,
      moveVideoToFolder,
      copyVideoToFolder,
      moveToTrash,
      restoreFromTrash,
      permanentlyDeleteTrash,
      emptyTrash,
      createFolder,
      renameFolder,
      deleteFolder,
      toggleFolderHidden,
      toggleFolderExcluded,
      createPlaylist,
      renamePlaylist,
      deletePlaylist,
      addVideosToPlaylist,
      removeVideoFromPlaylist,
      reorderPlaylistVideo,
      addBookmark,
      deleteBookmark,
      addSubtitleTrackFromFile,
      saveSubtitleTrack,
      deleteSubtitleTrack,
      removeHistoryItem,
      clearAllHistory,
      removeContinueWatching,
      removeStreamHistoryItem,
      clearStreamHistory,
      updatePreferences,
      updateProfile,
      completeOnboarding,
      exportLibraryBackupJson,
      authBusy,
      pendingVerificationEmail,
      gmailAuthorizedNotice,
      dismissGmailAuthorizedNotice,
      signUp,
      resendVerificationEmail,
      checkEmailVerificationStatus,
      cancelPendingVerification,
      signIn,
      signInWithGoogle,
      sendPasswordReset,
      resetPasswordWithRecovery,
      changeAccountPassword,
      updateAccountName,
      verifyPlayEntitlements,
      signOut,
      syncAccountData,
      restoreAccountData,
      deleteAccount,
      inspectedVideo,
      setInspectedVideo,
      castDialogOpen,
      setCastDialogOpen,
      toasts,
      showToast,
    }),
    [
      isHydrated,
      launchStage,
      route,
      pendingFolderId,
      searchQuery,
      videos,
      folders,
      playlists,
      history,
      bookmarks,
      subtitles,
      trash,
      streamHistory,
      preferences,
      profile,
      storageEstimate,
      vaultConfig,
      vaultUnlocked,
      privateVideos,
      setupVaultPin,
      unlockVaultWithPin,
      unlockVaultWithRecovery,
      changeVaultPin,
      lockVault,
      enableBiometricVault,
      disableBiometricVault,
      unlockVaultWithBiometric,
      updateVaultAutoLock,
      moveVideoToPrivate,
      importFilesToPrivate,
      restorePrivateVideo,
      renamePrivateVideo,
      deletePrivateVideo,
      wipePrivateVault,
      playPrivateVideo,
      activeSession,
      playerDisplayMode,
      shuffleEnabled,
      toggleShuffle,
      playVideo,
      playStreamUrl,
      playNextInQueue,
      playPrevInQueue,
      closePlayer,
      updatePlaybackProgress,
      recordPlayStart,
      isScanning,
      scanStatus,
      currentDeviceInfo,
      accountDevices,
      deviceDirectories,
      needsDeviceReconnect,
      deviceScanStatus,
      deviceLaunchPromptDismissed,
      dismissDeviceLaunchPrompt,
      runAutomaticDeviceDiscovery,
      connectDeviceFolder,
      reconnectDeviceDirectories,
      syncAllDeviceDirectories,
      unlinkDeviceDirectory,
      importFiles,
      importStarterSamples,
      refreshStorageEstimate,
      toggleFavorite,
      renameVideo,
      moveVideoToFolder,
      copyVideoToFolder,
      moveToTrash,
      restoreFromTrash,
      permanentlyDeleteTrash,
      emptyTrash,
      createFolder,
      renameFolder,
      deleteFolder,
      toggleFolderHidden,
      toggleFolderExcluded,
      createPlaylist,
      renamePlaylist,
      deletePlaylist,
      addVideosToPlaylist,
      removeVideoFromPlaylist,
      reorderPlaylistVideo,
      addBookmark,
      deleteBookmark,
      addSubtitleTrackFromFile,
      saveSubtitleTrack,
      deleteSubtitleTrack,
      removeHistoryItem,
      clearAllHistory,
      removeContinueWatching,
      removeStreamHistoryItem,
      clearStreamHistory,
      updatePreferences,
      updateProfile,
      completeOnboarding,
      exportLibraryBackupJson,
      authBusy,
      pendingVerificationEmail,
      gmailAuthorizedNotice,
      dismissGmailAuthorizedNotice,
      signUp,
      resendVerificationEmail,
      checkEmailVerificationStatus,
      cancelPendingVerification,
      signIn,
      signInWithGoogle,
      sendPasswordReset,
      resetPasswordWithRecovery,
      changeAccountPassword,
      updateAccountName,
      verifyPlayEntitlements,
      signOut,
      syncAccountData,
      restoreAccountData,
      deleteAccount,
      inspectedVideo,
      castDialogOpen,
      toasts,
      showToast,
    ]
  );

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
};

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used inside PlayerProvider');
  return ctx;
}
