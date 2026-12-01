import React, { useEffect, useState } from 'react';
import {
  Clock,
  Globe,
  Play,
  RotateCcw,
  Trash2,
  AlertTriangle,
  WifiOff,
  X,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import {
  formatBytes,
  formatDuration,
  formatRelativeDate,
  getDaysRemaining,
} from '../utils/formatters';
import { ConfirmModal } from './ActionModals';

const OPEN_TEST_STREAMS = [
  {
    title: 'Mux Adaptive HLS Test Stream (Multi-Bitrate)',
    url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    protocol: 'HLS (.m3u8)',
  },
  {
    title: 'Big Buck Bunny 30fps (DASH-IF Reference)',
    url: 'https://dash.akamaized.net/akamai/bbb_30fps/bbb_30fps.mpd',
    protocol: 'MPEG-DASH (.mpd)',
  },
  {
    title: 'Sintel Trailer (Open Blender Foundation MP4)',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
    protocol: 'HTTPS Progressive MP4',
  },
];

export const StreamingView: React.FC = () => {
  const { playStreamUrl, streamHistory, removeStreamHistoryItem, clearStreamHistory } =
    usePlayer();
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handlePlay = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmed = url.trim();
    if (!trimmed) {
      setError('Please enter an HTTP, HTTPS, HLS (.m3u8), or MPEG-DASH (.mpd) media URL.');
      return;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setError('Only http:// and https:// media URLs are supported.');
        return;
      }
      await playStreamUrl(trimmed, title);
    } catch {
      setError('Invalid URL format. Include https:// or http://');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Online Media Streaming</h1>
          <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mt-0.5">
            Stream direct HTTP/HTTPS video or audio (MP4, WebM, MP3, AAC), adaptive HLS (.m3u8),
            and MPEG-DASH (.mpd) sources with live quality switching and automatic network recovery.
          </p>
        </div>
        {!isOnline && (
          <div className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-500 text-xs font-semibold inline-flex items-center gap-2">
            <WifiOff className="w-4 h-4" />
            Offline — streams will resume when connectivity returns
          </div>
        )}
      </div>

      <form
        onSubmit={handlePlay}
        className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 space-y-4"
      >
        <div className="grid sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1.5">Stream URL</label>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/stream.m3u8, .mpd, .mp4, or .mp3"
              className="w-full h-11 px-4 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-sm outline-none focus:border-[#5145E5]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Title (Optional)</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Stream title"
              className="w-full h-11 px-4 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-sm outline-none focus:border-[#5145E5]"
            />
          </div>
        </div>

        {error && <p className="text-xs text-rose-500 font-medium">{error}</p>}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8]">
            Supports CORS-enabled HTTP/HTTPS progressive video, HLS (.m3u8), and MPEG-DASH (.mpd).
          </p>
          <button
            type="submit"
            className="w-full sm:w-auto justify-center min-h-[42px] px-6 py-2 rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-xs font-semibold inline-flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-white" />
            Play Stream
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        <div className="p-5 rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8">
          <h2 className="font-display text-base font-bold mb-3">Open Reference Streams</h2>
          <div className="space-y-2.5">
            {OPEN_TEST_STREAMS.map((st) => (
              <div
                key={st.url}
                className="p-3 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{st.title}</p>
                  <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums truncate">
                    {st.protocol}
                  </p>
                </div>
                <button
                  onClick={() => playStreamUrl(st.url, st.title)}
                  className="px-3.5 py-2 rounded-xl bg-[#5145E5] text-white text-xs font-semibold shrink-0"
                >
                  Stream
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-base font-bold">Streaming History</h2>
            {streamHistory.length > 0 && (
              <button
                onClick={clearStreamHistory}
                className="text-xs font-semibold text-rose-500 hover:underline"
              >
                Clear All
              </button>
            )}
          </div>
          {streamHistory.length === 0 ? (
            <p className="text-sm text-[#6E7080] dark:text-[#A8AAB8] py-4">
              Streams you play will appear here for quick reconnect.
            </p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {streamHistory.map((item) => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-between gap-2"
                >
                  <button
                    onClick={() => playStreamUrl(item.url, item.title)}
                    className="flex-1 min-w-0 flex items-center gap-2.5 text-left"
                  >
                    <Globe className="w-4 h-4 text-[#5145E5] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{item.title}</p>
                      <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums truncate">
                        {item.protocol} · {formatRelativeDate(item.playedAt)} · {item.url}
                      </p>
                    </div>
                  </button>
                  <button
                    onClick={() => removeStreamHistoryItem(item.id)}
                    aria-label={`Remove ${item.title} from stream history`}
                    className="p-1.5 rounded-lg hover:bg-rose-500/10 text-[#6E7080] hover:text-rose-500 shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const HistoryView: React.FC = () => {
  const {
    history,
    videos,
    playVideo,
    playStreamUrl,
    removeHistoryItem,
    clearAllHistory,
  } = usePlayer();
  const [filterText, setFilterText] = useState('');

  const totalWatchSeconds = videos.reduce(
    (acc, v) => acc + (v.playCount || 0) * Math.min(v.duration, v.playbackPosition || v.duration * 0.5),
    0
  );

  const filtered = history.filter((h) =>
    h.title.toLowerCase().includes(filterText.trim().toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Playback History</h1>
          <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums mt-0.5">
            {history.length} sessions · Total estimated watch time: {formatDuration(totalWatchSeconds)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <input
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter history..."
            className="flex-1 sm:flex-initial min-w-0 h-10 px-3.5 rounded-xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 text-xs outline-none"
          />
          {history.length > 0 && (
            <button
              onClick={clearAllHistory}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-rose-500/30 text-rose-500 text-xs font-semibold shrink-0"
            >
              Clear All History
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 p-10 text-center">
          <Clock className="w-10 h-10 mx-auto text-[#6E7080] mb-3" />
          <h2 className="font-display text-lg font-bold">No Playback History</h2>
          <p className="text-sm text-[#6E7080] dark:text-[#A8AAB8] mt-1">
            Videos you watch will be logged here with saved resume positions.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => {
            const linked = videos.find((v) => v.id === item.videoId);
            const pct =
              item.duration > 0 ? Math.min(100, Math.round((item.position / item.duration) * 100)) : 0;
            return (
              <div
                key={item.id}
                className="p-3 rounded-xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 flex items-center justify-between gap-3"
              >
                <button
                  onClick={() => {
                    if (linked) playVideo(linked, videos);
                    else if (item.streamUrl) playStreamUrl(item.streamUrl, item.title);
                  }}
                  className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1 text-left"
                >
                  <div className="relative w-20 sm:w-28 aspect-video rounded-lg overflow-hidden bg-[#111218] shrink-0">
                    {item.thumbnailDataUrl ? (
                      <img
                        src={item.thumbnailDataUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Globe className="w-5 h-5 text-white/40" />
                      </div>
                    )}
                    {pct > 0 && (
                      <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/25">
                        <div className="h-full bg-[#5145E5]" style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-sm truncate">{item.title}</p>
                    <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums mt-0.5">
                      Watched {formatRelativeDate(item.playedAt)} · {formatDuration(item.position)} /{' '}
                      {formatDuration(item.duration)}
                    </p>
                  </div>
                </button>
                <button
                  onClick={() => removeHistoryItem(item.id)}
                  aria-label="Remove history entry"
                  className="p-2 rounded-lg hover:bg-rose-500/10 text-[#6E7080] hover:text-rose-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const TrashView: React.FC = () => {
  const { trash, restoreFromTrash, permanentlyDeleteTrash, emptyTrash } = usePlayer();
  const [confirmEmptyOpen, setConfirmEmptyOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Trash & Recently Deleted</h1>
          <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mt-0.5">
            Deleted videos and songs remain recoverable for 30 days before permanent removal.
          </p>
        </div>

        {trash.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => restoreFromTrash(trash.map((t) => t.id))}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restore All
            </button>
            <button
              onClick={() => setConfirmEmptyOpen(true)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" /> Empty Trash
            </button>
          </div>
        )}
      </div>

      {trash.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 p-10 text-center">
          <Trash2 className="w-10 h-10 mx-auto text-[#6E7080] mb-3" />
          <h2 className="font-display text-lg font-bold">Trash is Empty</h2>
          <p className="text-sm text-[#6E7080] dark:text-[#A8AAB8] mt-1">
            Deleted library videos will appear here so you can restore or purge them.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {trash.map((item) => (
            <div
              key={item.id}
              className="p-3.5 rounded-xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-20 sm:w-24 aspect-video rounded-lg overflow-hidden bg-[#111218] shrink-0">
                  {item.video.thumbnailDataUrl && (
                    <img
                      src={item.video.thumbnailDataUrl}
                      alt={item.video.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-sm truncate">{item.video.title}</p>
                  <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums mt-0.5 truncate">
                    From /Device/{item.video.folderName} · {formatBytes(item.video.sizeBytes)} ·{' '}
                    {getDaysRemaining(item.expiresAt)}d left
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  onClick={() => restoreFromTrash([item.id])}
                  className="px-3.5 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#5145E5]"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Restore
                </button>
                <button
                  onClick={() => setDeleteTarget({ id: item.id, title: item.video.title })}
                  className="px-3.5 py-2 rounded-xl bg-rose-500/10 text-rose-500 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <AlertTriangle className="w-3.5 h-3.5" /> Delete Forever
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={confirmEmptyOpen}
        title="Empty Trash?"
        description="Permanently delete all videos currently in Trash? This cannot be undone."
        confirmLabel="Empty Trash"
        onConfirm={async () => {
          setConfirmEmptyOpen(false);
          await emptyTrash();
        }}
        onCancel={() => setConfirmEmptyOpen(false)}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete "${deleteTarget.title}" forever?` : 'Delete video'}
        description="This permanently removes the video and its saved metadata from local storage."
        confirmLabel="Delete Forever"
        onConfirm={async () => {
          if (deleteTarget) {
            await permanentlyDeleteTrash([deleteTarget.id]);
          }
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
