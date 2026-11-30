import React, { useRef } from 'react';
import {
  ChevronRight,
  Clock,
  Film,
  Folder,
  FolderOpen,
  Globe,
  HardDrive,
  Heart,
  ListVideo,
  Lock,
  Play,
  RefreshCw,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { VideoCard } from './VideoCard';
import { formatBytes, formatDuration } from '../utils/formatters';
import { supportsWebkitDirectoryFallback } from '../utils/deviceLibrary';

interface HomeDashboardProps {
  onOpenPlaylistModal: (videoIds: string[]) => void;
  onOpenMoveModal: (videoIds: string[]) => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  onOpenPlaylistModal,
  onOpenMoveModal,
}) => {
  const {
    videos,
    folders,
    playlists,
    history,
    trash,
    preferences,
    storageEstimate,
    setRoute,
    setPendingFolderId,
    playVideo,
    removeContinueWatching,
    importFiles,
    importStarterSamples,
    isScanning,
    deviceDirectories,
    needsDeviceReconnect,
    connectDeviceFolder,
    reconnectDeviceDirectories,
    syncAllDeviceDirectories,
  } = usePlayer();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const handleListDeviceVideos = async () => {
    const res = await connectDeviceFolder();
    if (res.fallbackNeeded) {
      if (supportsWebkitDirectoryFallback()) {
        folderInputRef.current?.click();
      } else {
        fileInputRef.current?.click();
      }
    }
  };

  const visibleVideos = videos.filter((v) => {
    const f = folders.find((fl) => fl.id === v.folderId);
    return !f?.isHidden && !f?.isExcluded;
  });

  const continueWatching = preferences.continueWatchingEnabled
    ? visibleVideos
        .filter((v) => v.playbackPosition > 0.5 && (v.duration === 0 || v.playbackPosition < v.duration * 0.96))
        .sort((a, b) => (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0))
    : [];

  const recentlyPlayed = history
    .map((h) => visibleVideos.find((v) => v.id === h.videoId))
    .filter((v): v is NonNullable<typeof v> => Boolean(v))
    .slice(0, 4);

  const recentlyAdded = [...visibleVideos]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 8);

  const mostPlayed = [...visibleVideos]
    .filter((v) => v.playCount > 0)
    .sort((a, b) => b.playCount - a.playCount)
    .slice(0, 4);

  const favoriteVideos = visibleVideos.filter((v) => v.isFavorite).slice(0, 4);
  const downloadFolderVideos = visibleVideos.filter((v) =>
    v.folderName.toLowerCase().includes('download')
  );

  const totalBytes = visibleVideos.reduce((acc, v) => acc + (v.sizeBytes || 0), 0);
  const downloadBytes = downloadFolderVideos.reduce((acc, v) => acc + (v.sizeBytes || 0), 0);

  return (
    <div className="space-y-8">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="video/*,.mkv,.avi,.mov,.flv,.wmv,.webm,.m4v,.3gp,.ts,.mpeg,.mpg"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) importFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) importFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Device Reconnect Banner */}
      {needsDeviceReconnect && (
        <section className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Smartphone className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold">Reconnect Linked Device Folder{deviceDirectories.length > 1 ? 's' : ''}</p>
              <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mt-0.5">
                Tap once to re-authorize browser read access and automatically refresh videos from your device.
              </p>
            </div>
          </div>
          <button
            onClick={() => reconnectDeviceDirectories()}
            disabled={isScanning}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
            Reconnect Device Videos
          </button>
        </section>
      )}

      {/* Empty Library Welcome Hero */}
      {visibleVideos.length === 0 ? (
        <section className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 p-5 sm:p-8 text-center">
          <div className="w-12 h-12 sm:w-14 sm:h-14 mx-auto rounded-2xl bg-[#5145E5]/10 text-[#5145E5] dark:text-[#766AF2] flex items-center justify-center mb-4">
            <Smartphone className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold">List Videos on This Device</h1>
          <p className="mt-2 text-xs sm:text-sm text-[#6E7080] dark:text-[#A8AAB8] max-w-lg mx-auto">
            Grant one-time folder or gallery access on your phone, tablet, laptop, or PC to list all
            MP4, WEBM, MKV, MOV, and AVI videos automatically — without copying files.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-2.5 sm:gap-3">
            <button
              onClick={handleListDeviceVideos}
              disabled={isScanning}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <FolderOpen className="w-4 h-4 shrink-0" />
              {isScanning ? 'Listing Device Videos...' : 'List Videos on This Device'}
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-black/10 dark:border-white/10 text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <Film className="w-4 h-4 shrink-0" />
              Choose Video Files
            </button>
            <button
              onClick={() => importStarterSamples()}
              disabled={isScanning}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#5145E5]/30 text-[#5145E5] dark:text-[#766AF2] text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              {isScanning ? 'Generating Clips...' : 'Load Starter HD Clips'}
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Quick Navigation Grid */}
          <section aria-label="Quick library destinations">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                {
                  label: 'All Videos',
                  count: `${visibleVideos.length} files`,
                  icon: Film,
                  target: 'all-videos' as const,
                },
                {
                  label: 'Favorites',
                  count: `${visibleVideos.filter((v) => v.isFavorite).length} saved`,
                  icon: Heart,
                  target: 'favorites' as const,
                },
                {
                  label: 'Private Vault',
                  count: 'AES-GCM Lock',
                  icon: Lock,
                  target: 'private' as const,
                },
                {
                  label: 'Online Stream',
                  count: 'HLS & HTTPS',
                  icon: Globe,
                  target: 'streaming' as const,
                },
                {
                  label: 'History',
                  count: `${history.length} watched`,
                  icon: Clock,
                  target: 'history' as const,
                },
                {
                  label: 'Trash',
                  count: `${trash.length} items`,
                  icon: Trash2,
                  target: 'trash' as const,
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.label}
                    onClick={() => setRoute(card.target)}
                    className="p-4 rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/6 dark:border-white/6 hover:border-[#5145E5]/50 text-left transition-colors"
                  >
                    <Icon className="w-5 h-5 text-[#5145E5] dark:text-[#766AF2]" />
                    <p className="mt-3 font-semibold text-sm truncate">{card.label}</p>
                    <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums mt-0.5">
                      {card.count}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Continue Watching */}
          {continueWatching.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-lg font-bold">Continue Watching</h2>
                <button
                  onClick={() => setRoute('history')}
                  className="text-xs font-semibold text-[#5145E5] dark:text-[#766AF2] inline-flex items-center gap-1"
                >
                  History <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                {continueWatching.slice(0, 3).map((v) => {
                  const pct =
                    v.duration > 0 ? Math.min(100, Math.round((v.playbackPosition / v.duration) * 100)) : 0;
                  return (
                    <div
                      key={v.id}
                      className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/6 dark:border-white/6 overflow-hidden flex items-center gap-3 p-3"
                    >
                      <button
                        onClick={() => playVideo(v, visibleVideos)}
                        className="relative w-28 aspect-video rounded-xl overflow-hidden bg-[#111218] shrink-0"
                      >
                        {v.thumbnailDataUrl && (
                          <img
                            src={v.thumbnailDataUrl}
                            alt={v.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        )}
                        <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                          <Play className="w-5 h-5 text-white fill-white" />
                        </div>
                        <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/30">
                          <div className="h-full bg-[#5145E5]" style={{ width: `${pct}%` }} />
                        </div>
                      </button>
                      <div className="min-w-0 flex-1">
                        <button
                          onClick={() => playVideo(v, visibleVideos)}
                          className="text-sm font-semibold truncate block w-full text-left hover:text-[#5145E5]"
                        >
                          {v.title}
                        </button>
                        <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums mt-1">
                          {formatDuration(v.playbackPosition)} / {formatDuration(v.duration)}
                        </p>
                      </div>
                      <button
                        onClick={() => removeContinueWatching(v.id)}
                        aria-label={`Remove ${v.title} from Continue Watching`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#6E7080] hover:text-rose-500"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* All / Recently Added Videos */}
          <section>
            <div className="flex flex-wrap items-center justify-between mb-4 gap-2 sm:gap-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                <h2 className="font-display text-lg font-bold">Recently Added</h2>
                {deviceDirectories.length > 0 && !needsDeviceReconnect && (
                  <button
                    onClick={() => syncAllDeviceDirectories(false)}
                    disabled={isScanning}
                    className="text-xs font-medium text-[#6E7080] dark:text-[#A8AAB8] hover:text-[#5145E5] inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3 h-3 ${isScanning ? 'animate-spin' : ''}`} />
                    Refresh Folders
                  </button>
                )}
              </div>
              <button
                onClick={() => setRoute('all-videos')}
                className="text-xs font-semibold text-[#5145E5] dark:text-[#766AF2] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                View All ({visibleVideos.length}) <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4">
              {recentlyAdded.map((video) => (
                <VideoCard
                  key={video.id}
                  video={video}
                  queue={recentlyAdded}
                  onAddToPlaylistClick={(id) => onOpenPlaylistModal([id])}
                  onMoveClick={(id) => onOpenMoveModal([id])}
                />
              ))}
            </div>
          </section>

          {/* Recently Played & Most Played */}
          {(recentlyPlayed.length > 0 || mostPlayed.length > 0) && (
            <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {recentlyPlayed.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="font-display text-lg font-bold">Recently Played</h2>
                    <button
                      onClick={() => setRoute('history')}
                      className="text-xs font-semibold text-[#5145E5] dark:text-[#766AF2]"
                    >
                      See all
                    </button>
                  </div>
                  <div className="space-y-2.5">
                    {recentlyPlayed.map((v) => (
                      <VideoCard
                        key={v.id}
                        video={v}
                        queue={recentlyPlayed}
                        layout="list"
                        onAddToPlaylistClick={(id) => onOpenPlaylistModal([id])}
                        onMoveClick={(id) => onMoveModalWrapper(id, onOpenMoveModal)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {mostPlayed.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="font-display text-lg font-bold">Most Played</h2>
                  </div>
                  <div className="space-y-2.5">
                    {mostPlayed.map((v) => (
                      <VideoCard
                        key={v.id}
                        video={v}
                        queue={mostPlayed}
                        layout="list"
                        onAddToPlaylistClick={(id) => onOpenPlaylistModal([id])}
                        onMoveClick={(id) => onMoveModalWrapper(id, onOpenMoveModal)}
                      />
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Folders & Playlists + Storage Overview */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {/* Video Folders */}
            <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/6 dark:border-white/6 p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-base font-bold">Video Folders</h2>
                <button
                  onClick={() => setRoute('folders')}
                  className="text-xs font-semibold text-[#5145E5] dark:text-[#766AF2]"
                >
                  Manage
                </button>
              </div>
              <div className="space-y-2">
                {folders
                  .filter((f) => !f.isHidden)
                  .slice(0, 5)
                  .map((f) => {
                    const count = visibleVideos.filter((v) => v.folderId === f.id).length;
                    return (
                      <button
                        key={f.id}
                        onClick={() => {
                          setPendingFolderId(f.id);
                          setRoute('folders');
                        }}
                        className="w-full px-3 py-2.5 rounded-xl flex items-center justify-between text-sm hover:bg-black/5 dark:hover:bg-white/5"
                      >
                        <span className="flex items-center gap-2.5 truncate">
                          <Folder className="w-4 h-4 text-[#5145E5] dark:text-[#766AF2] shrink-0" />
                          <span className="truncate font-medium">{f.name}</span>
                        </span>
                        <span className="font-mono-nums text-xs text-[#6E7080] dark:text-[#A8AAB8]">
                          {count}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Playlists */}
            <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/6 dark:border-white/6 p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-base font-bold">My Playlists</h2>
                <button
                  onClick={() => setRoute('playlists')}
                  className="text-xs font-semibold text-[#5145E5] dark:text-[#766AF2]"
                >
                  All Playlists
                </button>
              </div>
              {playlists.length === 0 ? (
                <div className="text-sm text-[#6E7080] dark:text-[#A8AAB8] py-4">
                  No playlists yet. Create one to queue up custom collections.
                  <button
                    onClick={() => setRoute('playlists')}
                    className="mt-3 block text-xs font-semibold text-[#5145E5] dark:text-[#766AF2]"
                  >
                    Create First Playlist
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {playlists.slice(0, 4).map((pl) => (
                    <button
                      key={pl.id}
                      onClick={() => setRoute('playlists')}
                      className="w-full px-3 py-2.5 rounded-xl flex items-center justify-between text-sm hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <ListVideo className="w-4 h-4 text-[#5145E5] dark:text-[#766AF2] shrink-0" />
                        <span className="truncate font-medium">{pl.name}</span>
                      </span>
                      <span className="font-mono-nums text-xs text-[#6E7080] dark:text-[#A8AAB8]">
                        {pl.videoIds.length} videos
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {favoriteVideos.length > 0 && (
                <button
                  onClick={() => setRoute('favorites')}
                  className="mt-3 w-full px-3 py-2 rounded-xl bg-rose-500/8 text-rose-500 text-xs font-semibold flex items-center justify-between"
                >
                  <span>Favorite Videos</span>
                  <span className="font-mono-nums">{favoriteVideos.length}</span>
                </button>
              )}
            </div>

            {/* Storage Overview */}
            <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/6 dark:border-white/6 p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-display text-base font-bold">Storage Overview</h2>
                  <HardDrive className="w-4 h-4 text-[#6E7080] dark:text-[#A8AAB8]" />
                </div>
                <div className="space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-[#6E7080] dark:text-[#A8AAB8]">Video Library</span>
                    <span className="font-mono-nums font-semibold">{formatBytes(totalBytes)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6E7080] dark:text-[#A8AAB8]">Downloads Folder</span>
                    <span className="font-mono-nums font-semibold">{formatBytes(downloadBytes)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6E7080] dark:text-[#A8AAB8]">Total Files</span>
                    <span className="font-mono-nums font-semibold">{visibleVideos.length}</span>
                  </div>
                  {storageEstimate.quotaBytes > 0 && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#6E7080] dark:text-[#A8AAB8] shrink-0">Browser Quota</span>
                      <span className="font-mono-nums font-semibold truncate text-right">
                        {formatBytes(storageEstimate.usageBytes)} / {formatBytes(storageEstimate.quotaBytes)}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <button
                onClick={() => setRoute('file-manager')}
                className="mt-4 w-full min-h-[40px] rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold hover:border-[#5145E5]"
              >
                Open File Manager
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  );
};

function onMoveModalWrapper(id: string, cb: (ids: string[]) => void) {
  cb([id]);
}
