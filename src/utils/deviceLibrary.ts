import { VideoItem } from '../types/vdplayer';
import { detectExtensionFromName } from './formatters';
import { extractVideoMetadataAndThumbnail } from './mediaEngine';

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
        if (SUPPORTED_VIDEO_EXTENSIONS.has(ext)) {
          try {
            const file = await fileHandle.getFile();
            videos.push({
              fileHandle,
              file,
              folderName: parentFolderName || rootHandle.name || 'Device Videos',
              relativePath: relPath,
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

export async function createVideoItemFromDeviceHandle(
  file: File,
  folderId: string,
  folderName: string,
  relativeKey: string
): Promise<VideoItem> {
  const meta = await extractVideoMetadataAndThumbnail(file, file.name);
  const ext = detectExtensionFromName(file.name);
  const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
  return {
    id: `dev-${crypto.randomUUID()}`,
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
    sourceType: 'device-handle',
    relativeKey,
  };
}
