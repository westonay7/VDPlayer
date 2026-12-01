export type AppRoute =
  | 'home'
  | 'music'
  | 'all-videos'
  | 'folders'
  | 'playlists'
  | 'favorites'
  | 'private'
  | 'streaming'
  | 'history'
  | 'file-manager'
  | 'trash'
  | 'settings'
  | 'account'
  | 'premium'
  | 'help';

export type LaunchStage = 'splash' | 'welcome' | 'onboarding' | 'permissions' | 'scanning' | 'ready';

export type ThemeMode = 'dark' | 'light' | 'system';

export type SortOption =
  | 'name-asc'
  | 'name-desc'
  | 'newest'
  | 'oldest'
  | 'largest'
  | 'smallest'
  | 'longest'
  | 'shortest'
  | 'resolution';

export type AspectRatioMode =
  | 'fit'
  | 'fill'
  | 'stretch'
  | '16:9'
  | '4:3'
  | '18:9'
  | '21:9'
  | 'original';

export type EqPresetName =
  | 'Normal'
  | 'Classical'
  | 'Dance'
  | 'Flat'
  | 'Hip-Hop'
  | 'Jazz'
  | 'Pop'
  | 'Rock'
  | 'Bass Boost'
  | 'Vocal';

export interface FilterState {
  format: string; // 'all' | 'MP4' | 'WEBM' | 'MKV' | ...
  resolution: string; // 'all' | '4K' | '1080p' | '720p' | 'SD'
  folderId: string; // 'all' | folderId
  favoritesOnly: boolean;
  recentlyPlayedOnly: boolean;
}

export interface VideoItem {
  id: string;
  title: string;
  fileName: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  duration: number; // seconds
  width: number;
  height: number;
  fps?: number;
  bitrateKbps?: number;
  videoCodec?: string;
  audioCodec?: string;
  audioChannels?: number;
  folderId: string;
  folderName: string;
  thumbnailDataUrl: string;
  createdAt: number;
  modifiedAt: number;
  lastPlayedAt?: number;
  playbackPosition: number; // seconds
  playCount: number;
  isFavorite: boolean;
  isSample?: boolean;
  streamUrl?: string; // if online stream saved or download
  sourceType: 'local' | 'sample' | 'stream' | 'device-handle' | 'device-opfs' | 'remote-device';
  relativeKey?: string; // dirId::relativePath for zero-copy device folder sync
  deviceId?: string;
  deviceName?: string;
  mediaType?: 'video' | 'audio';
  artist?: string;
  album?: string;
}

export interface AccountDeviceSummary {
  deviceId: string;
  deviceName: string;
  platform: string;
  isCreationDevice: boolean;
  videoCount: number;
  lastScannedAt: number;
  isCurrentDevice?: boolean;
}

export interface DeviceFolderLink {
  id: string;
  name: string;
  linkedAt: number;
  lastSyncedAt: number;
  permission: 'granted' | 'prompt';
}

export interface FolderItem {
  id: string;
  name: string;
  path: string;
  createdAt: number;
  isHidden: boolean;
  isExcluded: boolean;
}

export interface Playlist {
  id: string;
  name: string;
  videoIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface PlaybackHistoryItem {
  id: string;
  videoId: string;
  title: string;
  thumbnailDataUrl: string;
  duration: number;
  position: number;
  playedAt: number;
  sourceType: 'local' | 'sample' | 'stream' | 'device-handle' | 'device-opfs' | 'remote-device';
  streamUrl?: string;
}

export interface BookmarkItem {
  id: string;
  videoId: string;
  timestamp: number;
  label: string;
  createdAt: number;
}

export interface SubtitleCue {
  id: string;
  start: number; // seconds
  end: number; // seconds
  text: string;
}

export interface SubtitleTrack {
  id: string;
  videoId: string;
  label: string;
  language: string;
  format: 'SRT' | 'VTT' | 'ASS' | 'SSA' | 'SUB';
  cues: SubtitleCue[];
}

export interface SubtitleStyle {
  enabled: boolean;
  fontSize: number; // px, 14..36
  textColor: string;
  bgColor: string;
  bgOpacity: number; // 0..1
  bottomOffset: number; // px, 24..140
  syncOffsetSeconds: number; // -10..+10
  preferredLanguage: string;
}

export interface EqualizerState {
  enabled: boolean;
  preset: EqPresetName;
  bands: [number, number, number, number, number]; // -12 to +12 dB: 60Hz, 230Hz, 910Hz, 3.6kHz, 14kHz
  bassBoost: number; // 0..12
  trebleBoost: number; // 0..12
  balance: number; // -1 (L) to +1 (R)
  volumeBoost: number; // 1.0 to 2.0 (100%..200%)
  audioOnlyMode: boolean;
}

export interface StreamHistoryItem {
  id: string;
  url: string;
  title: string;
  protocol: 'HLS' | 'DASH' | 'HTTPS' | 'HTTP' | 'Progressive';
  playedAt: number;
}

export interface TrashItem {
  id: string;
  video: VideoItem;
  deletedAt: number;
  expiresAt: number; // 30 days later
}

export interface PrivateVideoMeta {
  id: string;
  title: string;
  fileName: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  duration: number;
  width: number;
  height: number;
  thumbnailDataUrl: string;
  encryptedIv: string; // base64
  addedAt: number;
}

export interface PrivateVaultConfig {
  isConfigured: boolean;
  pinHash: string; // PBKDF2 base64
  salt: string; // base64
  recoveryHash: string; // PBKDF2 of recovery key
  wrappedVaultKey?: string; // JSON { iv, data } encrypted with PIN-derived key
  recoveryWrappedKey?: string; // JSON { iv, data } encrypted with recovery-derived key
  biometricWrappedKey?: string; // JSON { iv, data } encrypted with non-extractable device CryptoKey
  autoLockMinutes: number;
  biometricEnabled: boolean;
  biometricCredentialId?: string;
}

export interface UserPreferences {
  onboardingCompleted: boolean;
  theme: ThemeMode;
  accentColor: string;
  layoutMode: 'grid' | 'list';
  defaultHomeRoute: AppRoute;
  autoScanOnLaunch: boolean;
  continueWatchingEnabled: boolean;
  autoPlayNext: boolean;
  rememberPosition: boolean;
  rememberPlaybackSpeed: boolean;
  defaultPlaybackSpeed: number;
  defaultAspectRatio: AspectRatioMode;
  seekIntervalSeconds: number; // 5, 10, 15, 30
  gestureSensitivity: number; // 0.5 .. 1.5
  autoHideControlsSeconds: number;
  confirmDelete: boolean;
  notificationsEnabled: boolean;
  backgroundPlaybackEnabled: boolean;
  personalizedAdsConsent: boolean;
  castReceiverAppId?: string;
  language: string;
  subtitleStyle: SubtitleStyle;
  equalizer: EqualizerState;
}

export interface UserProfile {
  id?: string;
  signedIn: boolean;
  name: string;
  email: string;
  gmailVerified?: boolean;
  createdAt?: number;
  lastSyncedAt?: number | null;
  plan: 'free' | 'pro';
  activeSubscriptionSku?: string;
}
