import { VideoItem } from '../types/vdplayer';
import { AUDIO_EXTENSIONS, detectExtensionFromName, isAudioMedia } from './formatters';
import {
  extractAudioMetadataAndCover,
  extractVideoMetadataAndThumbnail,
  parseAudioTitleAndArtist,
} from './mediaEngine';

export const SUPPORTED_VIDEO_EXTENSIONS = new Set([
  'mp4',
  'mkv',
  'avi',
  'mov',
  'flv',
  'wmv',
  'webm',
  'm4v',
  '3gp',
  'ts',
  'mpeg',
  'mpg',
  'ogv',
]);

export const SUPPORTED_AUDIO_EXTENSIONS = AUDIO_EXTENSIONS;

export const SUPPORTED_SUBTITLE_EXTENSIONS = new Set(['srt', 'vtt', 'ass', 'ssa', 'sub']);

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
    startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
  }) => Promise<FileSystemDirectoryHandle>;
}

interface PermissionCapableHandle {
  queryPermission?: (desc?: { mode?: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (desc?: { mode?: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

export interface CurrentDeviceInfo {
  deviceId: string;
  deviceName: string;
  platform: string;
  isCreationDevice: boolean;
}

const DEVICE_ID_STORAGE_KEY = 'vd_device_id';
const CREATION_DEVICE_STORAGE_KEY = 'vd_account_creation_device';

export function getCurrentDeviceInfo(): CurrentDeviceInfo {
  let deviceId = 'dev_web_primary';
  let isCreationDevice = false;

  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,128}$/.test(existing)) {
      deviceId = existing;
    } else {
      const raw =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID().replace(/-/g, '')
          : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      deviceId = `dev_${raw}`.slice(0, 64);
      try {
        localStorage.setItem(DEVICE_ID_STORAGE_KEY, deviceId);
      } catch {
        // Ignore private browsing storage quota warnings
      }
    }
    try {
      isCreationDevice = localStorage.getItem(CREATION_DEVICE_STORAGE_KEY) === '1';
    } catch {
      isCreationDevice = false;
    }
  }

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  let platform = 'Web Browser';
  let deviceName = 'This Device';

  if (/Android/i.test(ua)) {
    platform = 'Android';
    deviceName = /Mobile/i.test(ua) ? 'Android Phone' : 'Android Tablet';
  } else if (/iPad/i.test(ua)) {
    platform = 'iPadOS';
    deviceName = 'iPad';
  } else if (/iPhone|iPod/i.test(ua)) {
    platform = 'iOS';
    deviceName = 'iPhone';
  } else if (/CrOS/i.test(ua)) {
    platform = 'ChromeOS';
    deviceName = 'Chromebook';
  } else if (/Windows/i.test(ua)) {
    platform = 'Windows';
    deviceName = 'Windows PC';
  } else if (/Macintosh|Mac OS X/i.test(ua)) {
    platform = 'macOS';
    deviceName = 'Mac';
  } else if (/Linux/i.test(ua)) {
    platform = 'Linux';
    deviceName = 'Linux PC';
  }

  return {
    deviceId,
    deviceName,
    platform,
    isCreationDevice,
  };
}

export function markCurrentDeviceAsAccountCreationDevice(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(CREATION_DEVICE_STORAGE_KEY, '1');
  } catch {
    // Ignore
  }
}

export function isEmbeddedCrossOriginFrame(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isDirectoryPickerAvailable(): boolean {
  return typeof window !== 'undefined' && typeof (window as DirectoryPickerWindow).showDirectoryPicker === 'function';
}

export function supportsWebkitDirectoryFallback(): boolean {
  if (typeof document === 'undefined' || typeof navigator === 'undefined') return false;
  const isMobileOs = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (isMobileOs) return false;
  const input = document.createElement('input');
  return 'webkitdirectory' in input;
}

export async function queryDirectoryReadPermission(
  handle: FileSystemDirectoryHandle
): Promise<'granted' | 'prompt' | 'denied'> {
  const permHandle = handle as unknown as PermissionCapableHandle;
  if (typeof permHandle.queryPermission !== 'function') return 'granted';
  try {
    return await permHandle.queryPermission({ mode: 'read' });
  } catch {
    return 'prompt';
  }
}

export async function requestDirectoryReadPermission(
  handle: FileSystemDirectoryHandle
): Promise<'granted' | 'prompt' | 'denied'> {
  const permHandle = handle as unknown as PermissionCapableHandle;
  if (typeof permHandle.requestPermission !== 'function') return 'granted';
  try {
    return await permHandle.requestPermission({ mode: 'read' });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'SecurityError') {
      return 'prompt';
    }
    return 'denied';
  }
}

export async function pickDeviceVideoDirectory(): Promise<{
  handle?: FileSystemDirectoryHandle;
  cancelled?: boolean;
  needsUserGesture?: boolean;
  fallbackNeeded?: boolean;
}> {
  const win = window as DirectoryPickerWindow;
  if (typeof win.showDirectoryPicker !== 'function') {
    return { fallbackNeeded: true };
  }

  try {
    const handle = await win.showDirectoryPicker({
      id: 'vd-device-videos',
      mode: 'read',
      startIn: 'videos',
    });
    return { handle };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { cancelled: true };
    }
    const msg = err instanceof Error ? err.message : '';
    const userActivationMissing =
      typeof navigator !== 'undefined' &&
      'userActivation' in navigator &&
      !(navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation?.isActive;

    if (
      err instanceof DOMException &&
      err.name === 'SecurityError' &&
      (/gesture|activation/i.test(msg) || userActivationMissing) &&
      !/cross origin/i.test(msg)
    ) {
      return { needsUserGesture: true };
    }
    // Embedded cross-origin iframes or unsupported mobile implementations throw SecurityError
    return { fallbackNeeded: true };
  }
}

export interface DiscoveredDeviceVideo {
  fileHandle: FileSystemFileHandle;
  file: File;
  folderName: string;
  relativePath: string;
  mediaKind: 'video' | 'audio';
}

export interface DiscoveredDeviceSubtitle {
  file: File;
  relativePath: string;
  stemLower: string;
}

export async function collectDeviceMediaFromDirectory(
  rootHandle: FileSystemDirectoryHandle,
  maxEntries = 1200,
  maxDepth = 5
): Promise<{
  videos: DiscoveredDeviceVideo[];
  subtitles: DiscoveredDeviceSubtitle[];
}> {
  const videos: DiscoveredDeviceVideo[] = [];
  const subtitles: DiscoveredDeviceSubtitle[] = [];
  let visited = 0;

  const walk = async (
    dirHandle: FileSystemDirectoryHandle,
    parentFolderName: string,
    pathPrefix: string,
    depth: number
  ) => {
    if (depth > maxDepth || visited >= maxEntries) return;

    const iter = (
      dirHandle as unknown as {
        values: () => AsyncIterableIterator<FileSystemHandle>;
      }
    ).values();

    for await (const entry of iter) {
      if (visited >= maxEntries) break;
      visited += 1;

      if (entry.name.startsWith('.')) continue;

      const relPath = pathPrefix ? `${pathPrefix}/${entry.name}` : entry.name;

      if (entry.kind === 'directory') {
        if (entry.name === 'node_modules' || entry.name === '$RECYCLE.BIN') continue;
        await walk(entry as FileSystemDirectoryHandle, entry.name, relPath, depth + 1);
      } else if (entry.kind === 'file') {
        const fileHandle = entry as FileSystemFileHandle;
        const ext = entry.name.split('.').pop()?.toLowerCase() || '';
        const isVideo = SUPPORTED_VIDEO_EXTENSIONS.has(ext);
        const isAudio = SUPPORTED_AUDIO_EXTENSIONS.has(ext);
        if (isVideo || isAudio) {
          try {
            const file = await fileHandle.getFile();
            videos.push({
              fileHandle,
              file,
              folderName:
                parentFolderName || rootHandle.name || (isAudio ? 'Device Music' : 'Device Videos'),
              relativePath: relPath,
              mediaKind: isAudio ? 'audio' : 'video',
            });
          } catch {
            // Skip unreadable system/locked file
          }
        } else if (SUPPORTED_SUBTITLE_EXTENSIONS.has(ext)) {
          try {
            const file = await fileHandle.getFile();
            const stemLower = entry.name.replace(/\.[^/.]+$/, '').toLowerCase();
            subtitles.push({
              file,
              relativePath: relPath,
              stemLower,
            });
          } catch {
            // Skip unreadable subtitle
          }
        }
      }
    }
  };

  await walk(rootHandle, rootHandle.name || 'Device Videos', '', 0);
  return { videos, subtitles };
}

export async function collectDeviceMediaFromOPFS(): Promise<{
  videos: DiscoveredDeviceVideo[];
  subtitles: DiscoveredDeviceSubtitle[];
}> {
  if (typeof navigator === 'undefined' || !navigator.storage || typeof navigator.storage.getDirectory !== 'function') {
    return { videos: [], subtitles: [] };
  }
  try {
    const opfsRoot = await navigator.storage.getDirectory();
    const collected = await collectDeviceMediaFromDirectory(opfsRoot, 1200, 5);
    return {
      videos: collected.videos.map((v) => ({
        ...v,
        folderName: v.folderName && v.folderName !== 'Device Videos' ? v.folderName : 'Device Storage',
      })),
      subtitles: collected.subtitles,
    };
  } catch {
    return { videos: [], subtitles: [] };
  }
}

export async function getOpfsFileByRelativePath(relativePath: string): Promise<File | null> {
  if (typeof navigator === 'undefined' || !navigator.storage || typeof navigator.storage.getDirectory !== 'function') {
    return null;
  }
  const segments = relativePath.split('/').filter(Boolean);
  if (segments.length === 0) return null;
  try {
    let dir = await navigator.storage.getDirectory();
    for (let i = 0; i < segments.length - 1; i++) {
      dir = await dir.getDirectoryHandle(segments[i], { create: false });
    }
    const fileHandle = await dir.getFileHandle(segments[segments.length - 1], { create: false });
    return await fileHandle.getFile();
  } catch {
    return null;
  }
}

export async function createVideoItemFromDeviceHandle(
  file: File,
  folderId: string,
  folderName: string,
  relativeKey: string,
  sourceType: 'device-handle' | 'device-opfs' = 'device-handle',
  deviceMeta?: { deviceId: string; deviceName: string }
): Promise<VideoItem> {
  const ext = detectExtensionFromName(file.name);
  const isAudio = isAudioMedia({ mimeType: file.type, extension: ext, fileName: file.name });

  if (isAudio) {
    const parsed = parseAudioTitleAndArtist(file.name);
    const meta = await extractAudioMetadataAndCover(file, file.name);
    return {
      id: `${sourceType === 'device-opfs' ? 'opfs-aud' : 'dev-aud'}-${crypto.randomUUID()}`,
      title: parsed.title || file.name,
      fileName: file.name,
      extension: ext,
      mimeType: file.type || `audio/${ext.toLowerCase() === 'mp3' ? 'mpeg' : ext.toLowerCase()}`,
      sizeBytes: file.size,
      duration: meta.duration,
      width: 0,
      height: 0,
      bitrateKbps: meta.bitrateKbps,
      videoCodec: 'Audio Track',
      audioCodec: ext === 'MP3' ? 'MP3 Stereo' : ext === 'FLAC' ? 'FLAC Lossless' : `${ext} Stereo`,
      audioChannels: 2,
      folderId,
      folderName,
      thumbnailDataUrl: meta.thumbnailDataUrl,
      createdAt: file.lastModified || Date.now(),
      modifiedAt: file.lastModified || Date.now(),
      playbackPosition: 0,
      playCount: 0,
      isFavorite: false,
      sourceType,
      relativeKey,
      deviceId: deviceMeta?.deviceId,
      deviceName: deviceMeta?.deviceName,
      mediaType: 'audio',
      artist: parsed.artist,
    };
  }

  const meta = await extractVideoMetadataAndThumbnail(file, file.name);
  const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
  return {
    id: `${sourceType === 'device-opfs' ? 'opfs' : 'dev'}-${crypto.randomUUID()}`,
    title: cleanTitle || file.name,
    fileName: file.name,
    extension: ext,
    mimeType: file.type || `video/${ext.toLowerCase()}`,
    sizeBytes: file.size,
    duration: meta.duration,
    width: meta.width,
    height: meta.height,
    bitrateKbps: meta.bitrateKbps,
    videoCodec: ext === 'WEBM' ? 'VP8/VP9/AV1' : 'H.264 / HEVC',
    audioCodec: ext === 'WEBM' ? 'Opus / Vorbis' : 'AAC Stereo',
    audioChannels: 2,
    folderId,
    folderName,
    thumbnailDataUrl: meta.thumbnailDataUrl,
    createdAt: file.lastModified || Date.now(),
    modifiedAt: file.lastModified || Date.now(),
    playbackPosition: 0,
    playCount: 0,
    isFavorite: false,
    sourceType,
    relativeKey,
    deviceId: deviceMeta?.deviceId,
    deviceName: deviceMeta?.deviceName,
    mediaType: 'video',
  };
}
