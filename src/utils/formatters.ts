export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const totalSec = Math.floor(seconds);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, i);
  return `${value >= 100 || i === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[i]}`;
}

export const AUDIO_EXTENSIONS = new Set([
  'mp3',
  'wav',
  'flac',
  'aac',
  'm4a',
  'ogg',
  'opus',
  'wma',
  'weba',
  'alac',
  'aiff',
]);

export function isAudioMedia(item: {
  mediaType?: 'video' | 'audio';
  mimeType?: string;
  extension?: string;
  fileName?: string;
  streamUrl?: string;
}): boolean {
  if (item.mediaType === 'audio') return true;
  if (item.mediaType === 'video') return false;
  const mime = (item.mimeType || '').toLowerCase();
  if (mime.startsWith('audio/')) return true;
  const ext = (item.extension || '').toLowerCase();
  if (ext && AUDIO_EXTENSIONS.has(ext)) return true;
  const targetName = item.fileName || item.streamUrl || '';
  const nameExt = targetName.split('?')[0].split('#')[0].split('.').pop()?.toLowerCase() || '';
  return AUDIO_EXTENSIONS.has(nameExt);
}

export function getResolutionLabel(
  width: number,
  height: number,
  mediaType?: 'video' | 'audio'
): string {
  if (mediaType === 'audio') return 'Audio';
  const maxDim = Math.max(width, height);
  const minDim = Math.min(width, height);
  if (maxDim >= 3800 || minDim >= 2160) return '4K';
  if (maxDim >= 2500 || minDim >= 1440) return '1440p';
  if (maxDim >= 1900 || minDim >= 1080) return '1080p';
  if (maxDim >= 1200 || minDim >= 720) return '720p';
  if (minDim >= 480) return '480p';
  if (width === 0 || height === 0) return 'Stream';
  return `${minDim}p`;
}

export function formatDateShort(timestamp: number): string {
  if (!timestamp) return 'Unknown';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(timestamp));
}

export function formatRelativeDate(timestamp: number): string {
  if (!timestamp) return 'Never';
  const diffMs = Date.now() - timestamp;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return formatDateShort(timestamp);
}

export function formatBitrate(kbps?: number): string {
  if (!kbps || !Number.isFinite(kbps)) return 'Variable';
  if (kbps >= 1000) return `${(kbps / 1000).toFixed(2)} Mbps`;
  return `${Math.round(kbps)} kbps`;
}

export function getDaysRemaining(expiresAt: number): number {
  const diff = expiresAt - Date.now();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

export function detectExtensionFromName(name: string): string {
  const clean = name.split('?')[0].split('#')[0];
  const parts = clean.split('.');
  if (parts.length < 2) return 'MP4';
  return parts[parts.length - 1].toUpperCase();
}
