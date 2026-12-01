import React, { useState } from 'react';
import { Bookmark, Download, Heart, Music, Play, Trash2, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { dbService } from '../services/db';
import {
  formatBitrate,
  formatBytes,
  formatDateShort,
  formatDuration,
  formatRelativeDate,
  getResolutionLabel,
  isAudioMedia,
} from '../utils/formatters';
import { extractAudioWavFromBlob } from '../utils/mediaEngine';

export const VideoInfoModal: React.FC = () => {
  const {
    inspectedVideo,
    setInspectedVideo,
    playVideo,
    toggleFavorite,
    moveToTrash,
    bookmarks,
    deleteBookmark,
    subtitles,
    showToast,
  } = usePlayer();
  const [extracting, setExtracting] = useState(false);

  if (!inspectedVideo) return null;

  const v = inspectedVideo;
  const videoBookmarks = bookmarks
    .filter((b) => b.videoId === v.id)
    .sort((a, b) => a.timestamp - b.timestamp);
  const videoSubtitles = subtitles.filter((s) => s.videoId === v.id);
  const progressPct =
    v.duration > 0 ? Math.min(100, Math.round((v.playbackPosition / v.duration) * 100)) : 0;

  const handleExtractAudio = async () => {
    setExtracting(true);
    try {
      let blob: Blob | undefined = await dbService.getVideoBlob(v.id);
      if (!blob && v.sourceType === 'device-handle') {
        const handle = await dbService.getDeviceFileHandle(v.id);
        if (handle) {
          const handleWithPerm = handle as FileSystemFileHandle & {
            queryPermission?: (desc: { mode: 'read' }) => Promise<PermissionState>;
            requestPermission?: (desc: { mode: 'read' }) => Promise<PermissionState>;
          };
          if (handleWithPerm.queryPermission && handleWithPerm.requestPermission) {
            const state = await handleWithPerm.queryPermission({ mode: 'read' });
            if (state !== 'granted') {
              await handleWithPerm.requestPermission({ mode: 'read' });
            }
          }
          blob = await handle.getFile();
        }
      }
      if (!blob) {
        showToast('Audio extraction requires a locally accessible video file', 'error');
        return;
      }
      const wavBlob = await extractAudioWavFromBlob(blob);
      const url = URL.createObjectURL(wavBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${v.title.replace(/[^a-z0-9_-]/gi, '_')}.wav`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Audio track extracted and saved as WAV', 'success');
    } catch {
      showToast('Could not decode audio track from this video container', 'error');
    } finally {
      setExtracting(false);
    }
  };

  const isAudio = isAudioMedia(v);
  const rows: Array<[string, string]> = [
    ['File Name', v.fileName],
    ...(isAudio && v.artist ? [['Artist', v.artist] as [string, string]] : []),
    ['Container Format', v.extension],
    ['MIME Type', v.mimeType || 'Unknown'],
    ['File Size', formatBytes(v.sizeBytes)],
    ['Folder Location', `/Device/${v.folderName}`],
    ['Duration', formatDuration(v.duration)],
    isAudio
      ? ['Media Type', 'Music / Audio Track']
      : [
          'Resolution',
          v.width && v.height
            ? `${v.width} × ${v.height} (${getResolutionLabel(v.width, v.height)})`
            : 'Adaptive Stream',
        ],
    ...(!isAudio ? [['Frame Rate', v.fps ? `${v.fps} fps` : 'Standard'] as [string, string]] : []),
    ...(!isAudio ? [['Video Codec', v.videoCodec || 'Browser Decoded'] as [string, string]] : []),
    ['Audio Codec', v.audioCodec || 'Stereo Audio'],
    ['Audio Channels', v.audioChannels ? `${v.audioChannels} Channels` : '2 Channels'],
    ...(!isAudio ? [['Subtitle Tracks', `${videoSubtitles.length} Saved External`] as [string, string]] : []),
    ['Estimated Bitrate', formatBitrate(v.bitrateKbps)],
    ['Date Created', formatDateShort(v.createdAt)],
    ['Date Modified', formatDateShort(v.modifiedAt)],
    ['Last Played', v.lastPlayedAt ? formatRelativeDate(v.lastPlayedAt) : 'Not played yet'],
    ['Playback Progress', `${formatDuration(v.playbackPosition)} (${progressPct}%)`],
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="max-w-xl w-full max-h-[90dvh] flex flex-col bg-white dark:bg-[#1B1D26] rounded-2xl border border-black/10 dark:border-white/10 shadow-2xl overflow-hidden">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-black/10 dark:border-white/10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold truncate">{v.title}</h2>
            <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8]">Media Properties &amp; Technical Details</p>
          </div>
          <button
            onClick={() => setInspectedVideo(null)}
            aria-label="Close video information"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-black/5 dark:hover:bg-white/5 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto space-y-5">
          {v.thumbnailDataUrl && (
            <div
              className={`${
                isAudio ? 'w-44 h-44 mx-auto aspect-square' : 'aspect-video w-full'
              } rounded-xl overflow-hidden bg-[#111218]`}
            >
              <img
                src={v.thumbnailDataUrl}
                alt={v.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div className="divide-y divide-black/5 dark:divide-white/5 border border-black/5 dark:border-white/5 rounded-xl overflow-hidden">
            {rows.map(([label, val]) => (
              <div
                key={label}
                className="px-3 sm:px-4 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
              >
                <span className="text-[#6E7080] dark:text-[#A8AAB8] shrink-0">{label}</span>
                <span className="font-mono-nums text-right truncate max-w-[58%]">{val}</span>
              </div>
            ))}
          </div>

          {/* Saved Video Bookmarks */}
          <div className="border border-black/5 dark:border-white/5 rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-black/[0.02] dark:bg-white/[0.02] border-b border-black/5 dark:border-white/5 flex items-center justify-between">
              <span className="text-xs font-semibold inline-flex items-center gap-1.5">
                <Bookmark className="w-3.5 h-3.5 text-[#5145E5] dark:text-[#766AF2]" />
                Saved Bookmarks ({videoBookmarks.length})
              </span>
            </div>
            {videoBookmarks.length === 0 ? (
              <p className="px-4 py-3 text-xs text-[#6E7080] dark:text-[#A8AAB8]">
                No bookmarks yet. Add timestamp bookmarks during playback from the player top bar.
              </p>
            ) : (
              <div className="divide-y divide-black/5 dark:divide-white/5">
                {videoBookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono-nums font-semibold text-[#5145E5] dark:text-[#766AF2]">
                        {formatDuration(bm.timestamp)}
                      </span>
                      <p className="truncate font-medium">{bm.label}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => {
                          const target = v;
                          setInspectedVideo(null);
                          playVideo(target, undefined, false, bm.timestamp);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#5145E5] hover:bg-[#4338CA] text-white font-semibold inline-flex items-center gap-1"
                      >
                        <Play className="w-3 h-3 fill-white" />
                        Jump & Play
                      </button>
                      <button
                        onClick={() => deleteBookmark(bm.id)}
                        aria-label={`Delete bookmark ${bm.label}`}
                        className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-black/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleExtractAudio}
              disabled={extracting || v.sourceType === 'stream'}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-40"
            >
              {extracting ? <Download className="w-4 h-4 animate-bounce" /> : <Music className="w-4 h-4" />}
              {extracting ? 'Extracting WAV...' : 'Extract Audio (.WAV)'}
            </button>
            <button
              onClick={() => toggleFavorite(v.id)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Heart className={`w-4 h-4 ${v.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
              {v.isFavorite ? 'Favorited' : 'Favorite'}
            </button>
            <button
              onClick={() => {
                moveToTrash([v.id]);
                setInspectedVideo(null);
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-rose-500/25 text-rose-500 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" />
              Trash
            </button>
          </div>

          <button
            onClick={() => {
              const target = v;
              setInspectedVideo(null);
              playVideo(target);
            }}
            className="min-h-[40px] px-5 py-2 rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Play className="w-4 h-4 fill-white" />
            {isAudio ? 'Play Track' : 'Play Video'}
          </button>
        </div>
      </div>
    </div>
  );
};
