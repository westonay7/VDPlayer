import {
  BookmarkItem,
  FolderItem,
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

const DB_NAME = 'VDPlayerDB';
const DB_VERSION = 2;

const STORES = {
  videos: 'videos',
  videoBlobs: 'videoBlobs',
  deviceDirectories: 'deviceDirectories',
  deviceFileHandles: 'deviceFileHandles',
  folders: 'folders',
  playlists: 'playlists',
  history: 'history',
  bookmarks: 'bookmarks',
  subtitles: 'subtitles',
  privateMeta: 'privateMeta',
  privateBlobs: 'privateBlobs',
  trash: 'trash',
  streamHistory: 'streamHistory',
  kv: 'kv',
} as const;

export const DEFAULT_PREFERENCES: UserPreferences = {
  onboardingCompleted: false,
  theme: 'dark',
  accentColor: '#5145E5',
  layoutMode: 'grid',
  defaultHomeRoute: 'home',
  autoScanOnLaunch: true,
  continueWatchingEnabled: true,
  autoPlayNext: true,
  rememberPosition: true,
  rememberPlaybackSpeed: false,
  defaultPlaybackSpeed: 1.0,
  defaultAspectRatio: 'fit',
  seekIntervalSeconds: 10,
  gestureSensitivity: 1.0,
  autoHideControlsSeconds: 4,
  confirmDelete: true,
  notificationsEnabled: false,
  backgroundPlaybackEnabled: true,
  personalizedAdsConsent: false,
  castReceiverAppId: '',
  language: 'English',
  subtitleStyle: {
    enabled: true,
    fontSize: 20,
    textColor: '#FFFFFF',
    bgColor: '#000000',
    bgOpacity: 0.65,
    bottomOffset: 58,
    syncOffsetSeconds: 0,
    preferredLanguage: 'en',
  },
  equalizer: {
    enabled: true,
    preset: 'Normal',
    bands: [0, 0, 0, 0, 0],
    bassBoost: 0,
    trebleBoost: 0,
    balance: 0,
    volumeBoost: 1.0,
    audioOnlyMode: false,
  },
};

export const DEFAULT_VAULT_CONFIG: PrivateVaultConfig = {
  isConfigured: false,
  pinHash: '',
  salt: '',
  recoveryHash: '',
  autoLockMinutes: 5,
  biometricEnabled: false,
};

export const DEFAULT_PROFILE: UserProfile = {
  signedIn: false,
  name: 'Guest Viewer',
  email: '',
  plan: 'free',
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      Object.values(STORES).forEach((storeName) => {
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName);
        }
      });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

async function getByKey<T>(storeName: string, key: string): Promise<T | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function putByKey<T>(storeName: string, key: string, value: T): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteByKey(storeName: string, key: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function clearStore(storeName: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export const dbService = {
  // Videos
  getAllVideos: () => getAllFromStore<VideoItem>(STORES.videos),
  saveVideo: (video: VideoItem) => putByKey(STORES.videos, video.id, video),
  deleteVideoMeta: (id: string) => deleteByKey(STORES.videos, id),

  // Video Blobs
  getVideoBlob: (id: string) => getByKey<Blob>(STORES.videoBlobs, id),
  saveVideoBlob: (id: string, blob: Blob) => putByKey(STORES.videoBlobs, id, blob),
  deleteVideoBlob: (id: string) => deleteByKey(STORES.videoBlobs, id),

  // Device Directory & File Handles (Zero-Copy Local Listing)
  getAllDeviceDirectories: () =>
    getAllFromStore<{
      id: string;
      name: string;
      handle: FileSystemDirectoryHandle;
      linkedAt: number;
      lastSyncedAt: number;
    }>(STORES.deviceDirectories),
  saveDeviceDirectory: (entry: {
    id: string;
    name: string;
    handle: FileSystemDirectoryHandle;
    linkedAt: number;
    lastSyncedAt: number;
  }) => putByKey(STORES.deviceDirectories, entry.id, entry),
  deleteDeviceDirectory: (id: string) => deleteByKey(STORES.deviceDirectories, id),

  getDeviceFileHandle: (videoId: string) =>
    getByKey<FileSystemFileHandle>(STORES.deviceFileHandles, videoId),
  saveDeviceFileHandle: (videoId: string, handle: FileSystemFileHandle) =>
    putByKey(STORES.deviceFileHandles, videoId, handle),
  deleteDeviceFileHandle: (videoId: string) => deleteByKey(STORES.deviceFileHandles, videoId),

  // Folders
  getAllFolders: () => getAllFromStore<FolderItem>(STORES.folders),
  saveFolder: (folder: FolderItem) => putByKey(STORES.folders, folder.id, folder),
  deleteFolder: (id: string) => deleteByKey(STORES.folders, id),

  // Playlists
  getAllPlaylists: () => getAllFromStore<Playlist>(STORES.playlists),
  savePlaylist: (playlist: Playlist) => putByKey(STORES.playlists, playlist.id, playlist),
  deletePlaylist: (id: string) => deleteByKey(STORES.playlists, id),

  // History
  getAllHistory: () => getAllFromStore<PlaybackHistoryItem>(STORES.history),
  saveHistoryItem: (item: PlaybackHistoryItem) => putByKey(STORES.history, item.id, item),
  deleteHistoryItem: (id: string) => deleteByKey(STORES.history, id),
  clearHistory: () => clearStore(STORES.history),

  // Bookmarks
  getAllBookmarks: () => getAllFromStore<BookmarkItem>(STORES.bookmarks),
  saveBookmark: (item: BookmarkItem) => putByKey(STORES.bookmarks, item.id, item),
  deleteBookmark: (id: string) => deleteByKey(STORES.bookmarks, id),

  // Subtitles
  getAllSubtitles: () => getAllFromStore<SubtitleTrack>(STORES.subtitles),
  saveSubtitleTrack: (track: SubtitleTrack) => putByKey(STORES.subtitles, track.id, track),
  deleteSubtitleTrack: (id: string) => deleteByKey(STORES.subtitles, id),

  // Private Vault
  getAllPrivateMeta: () => getAllFromStore<PrivateVideoMeta>(STORES.privateMeta),
  savePrivateMeta: (meta: PrivateVideoMeta) => putByKey(STORES.privateMeta, meta.id, meta),
  deletePrivateMeta: (id: string) => deleteByKey(STORES.privateMeta, id),
  getPrivateBlob: (id: string) => getByKey<ArrayBuffer>(STORES.privateBlobs, id),
  savePrivateBlob: (id: string, buffer: ArrayBuffer) => putByKey(STORES.privateBlobs, id, buffer),
  deletePrivateBlob: (id: string) => deleteByKey(STORES.privateBlobs, id),
  clearPrivateVaultData: async () => {
    await clearStore(STORES.privateMeta);
    await clearStore(STORES.privateBlobs);
    await putByKey(STORES.kv, 'vaultConfig', DEFAULT_VAULT_CONFIG);
    await deleteByKey(STORES.kv, 'biometricWrappingKey');
  },

  // Non-extractable Biometric Wrapping Key
  getBiometricWrappingKey: () => getByKey<CryptoKey>(STORES.kv, 'biometricWrappingKey'),
  saveBiometricWrappingKey: (key: CryptoKey) => putByKey(STORES.kv, 'biometricWrappingKey', key),
  deleteBiometricWrappingKey: () => deleteByKey(STORES.kv, 'biometricWrappingKey'),

  // Trash
  getAllTrash: () => getAllFromStore<TrashItem>(STORES.trash),
  saveTrashItem: (item: TrashItem) => putByKey(STORES.trash, item.id, item),
  deleteTrashItem: (id: string) => deleteByKey(STORES.trash, id),
  clearTrash: () => clearStore(STORES.trash),

  // Stream History
  getAllStreamHistory: () => getAllFromStore<StreamHistoryItem>(STORES.streamHistory),
  saveStreamHistory: (item: StreamHistoryItem) => putByKey(STORES.streamHistory, item.id, item),
  deleteStreamHistoryItem: (id: string) => deleteByKey(STORES.streamHistory, id),
  clearStreamHistory: () => clearStore(STORES.streamHistory),

  // Preferences & Config
  getPreferences: async (): Promise<UserPreferences> => {
    const saved = await getByKey<Partial<UserPreferences>>(STORES.kv, 'preferences');
    return {
      ...DEFAULT_PREFERENCES,
      ...saved,
      subtitleStyle: { ...DEFAULT_PREFERENCES.subtitleStyle, ...(saved?.subtitleStyle || {}) },
      equalizer: { ...DEFAULT_PREFERENCES.equalizer, ...(saved?.equalizer || {}) },
    };
  },
  savePreferences: (prefs: UserPreferences) => putByKey(STORES.kv, 'preferences', prefs),

  getVaultConfig: async (): Promise<PrivateVaultConfig> => {
    const saved = await getByKey<PrivateVaultConfig>(STORES.kv, 'vaultConfig');
    return saved || DEFAULT_VAULT_CONFIG;
  },
  saveVaultConfig: (cfg: PrivateVaultConfig) => putByKey(STORES.kv, 'vaultConfig', cfg),

  getUserProfile: async (): Promise<UserProfile> => {
    const saved = await getByKey<UserProfile>(STORES.kv, 'userProfile');
    return saved || DEFAULT_PROFILE;
  },
  saveUserProfile: (profile: UserProfile) => putByKey(STORES.kv, 'userProfile', profile),

  getStorageEstimate: async (): Promise<{ usageBytes: number; quotaBytes: number }> => {
    if (navigator.storage && navigator.storage.estimate) {
      try {
        const est = await navigator.storage.estimate();
        return {
          usageBytes: est.usage || 0,
          quotaBytes: est.quota || 0,
        };
      } catch {
        return { usageBytes: 0, quotaBytes: 0 };
      }
    }
    return { usageBytes: 0, quotaBytes: 0 };
  },
};
