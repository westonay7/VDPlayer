import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Film,
  FolderInput,
  Heart,
  LayoutGrid,
  List,
  ListPlus,
  LogIn,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { FilterState, SortOption } from '../types/vdplayer';
import { getResolutionLabel, isAudioMedia } from '../utils/formatters';
import { VideoCard } from './VideoCard';

interface LibraryViewProps {
  mode: 'all' | 'favorites';
  onOpenPlaylistModal: (videoIds: string[]) => void;
  onOpenMoveModal: (videoIds: string[]) => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  mode,
  onOpenPlaylistModal,
  onOpenMoveModal,
}) => {
  const {
    videos,
    folders,
    searchQuery,
    setSearchQuery,
    preferences,
    updatePreferences,
    playVideo,
    toggleFavorite,
    moveToTrash,
    isScanning,
    scanStatus,
    createPlaylist,
    deviceDirectories,
    accountDevices,
    profile,
    setRoute,
  } = usePlayer();

  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<FilterState>({
    format: 'all',
    resolution: 'all',
    folderId: 'all',
    favoritesOnly: mode === 'favorites',
    recentlyPlayedOnly: false,
  });

  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const availableFormats = useMemo(
    () => Array.from(new Set(videos.map((v) => v.extension))).sort(),
    [videos]
  );

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const visibleFolderIds = new Set(
      folders.filter((f) => !f.isHidden && !f.isExcluded).map((f) => f.id)
    );

    const list = videos.filter((v) => {
      if (!visibleFolderIds.has(v.folderId) && v.folderId !== 'folder-streams') return false;
      if (mode === 'favorites' && !v.isFavorite) return false;
      if (filters.favoritesOnly && !v.isFavorite) return false;
      if (filters.recentlyPlayedOnly && !v.lastPlayedAt) return false;
      if (filters.format !== 'all' && v.extension !== filters.format) return false;
      if (filters.folderId !== 'all' && v.folderId !== filters.folderId) return false;
      const isAudio = isAudioMedia(v);
      const res = getResolutionLabel(v.width, v.height, isAudio ? 'audio' : 'video');
      if (filters.resolution !== 'all') {
        if (filters.resolution === 'SD') {
          if (res === '4K' || res === '1440p' || res === '1080p' || res === '720p' || res === 'Audio') {
            return false;
          }
        } else if (res !== filters.resolution) {
          return false;
        }
      }
      if (q) {
        const hay = `${v.title} ${v.artist || ''} ${v.fileName} ${v.folderName} ${v.extension} ${res}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'name-asc':
          return a.title.localeCompare(b.title);
        case 'name-desc':
          return b.title.localeCompare(a.title);
        case 'newest':
          return b.createdAt - a.createdAt;
        case 'oldest':
          return a.createdAt - b.createdAt;
        case 'largest':
          return b.sizeBytes - a.sizeBytes;
        case 'smallest':
          return a.sizeBytes - b.sizeBytes;
        case 'longest':
          return b.duration - a.duration;
        case 'shortest':
          return a.duration - b.duration;
        case 'resolution':
          return b.width * b.height - a.width * a.height;
        default:
          return 0;
      }
    });

    return sorted;
  }, [videos, folders, mode, filters, searchQuery, sortBy]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSelectAll = () => {
    if (selectedIds.length === filteredVideos.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredVideos.map((v) => v.id));
    }
  };

  const handleBatchFavorite = async () => {
    for (const id of selectedIds) {
      const vid = videos.find((v) => v.id === id);
      if (vid && !vid.isFavorite) await toggleFavorite(id);
    }
    setSelectMode(false);
    setSelectedIds([]);
  };

  const handleBatchDelete = async () => {
    await moveToTrash(selectedIds);
    setSelectMode(false);
    setSelectedIds([]);
  };

  return (
    <div className="space-y-6">

      {isScanning && (
        <div className="p-4 rounded-2xl bg-[#5145E5]/10 border border-[#5145E5]/30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <RefreshCw className="w-4 h-4 text-[#5145E5] dark:text-[#766AF2] animate-spin shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#191A23] dark:text-white">
                Scanning Device Storage
              </p>
              <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] truncate">
                {scanStatus.label || 'Reading video metadata & thumbnails...'}
              </p>
            </div>
          </div>
          {scanStatus.total > 0 && (
            <span className="font-mono-nums text-xs font-semibold text-[#5145E5] dark:text-[#766AF2] shrink-0">
              {scanStatus.current} / {scanStatus.total}
            </span>
          )}
        </div>
      )}

      {mode === 'all' && (deviceDirectories.length > 0 || (profile.signedIn && accountDevices.length > 0)) && (
        <div className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#6E7080] dark:text-[#A8AAB8] min-w-0">
            <Smartphone className="w-3.5 h-3.5 text-[#5145E5] dark:text-[#766AF2] shrink-0" />
            <span className="truncate">
              Auto-synced devices &amp; folders:{' '}
              {accountDevices.length > 0
                ? accountDevices.map((d) => d.deviceName).join(', ')
                : deviceDirectories.map((d) => d.name).join(', ')}
            </span>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">
            {mode === 'favorites' ? 'Favorites' : searchQuery ? `Search: "${searchQuery}"` : 'All Media'}
          </h1>
          <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums mt-0.5">
            {filteredVideos.length} item{filteredVideos.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === 'favorites' && filteredVideos.length > 0 && (
            <>
              <button
                onClick={() => playVideo(filteredVideos[0], filteredVideos)}
                className="min-h-[42px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-[#5145E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                Play All
              </button>
              <button
                onClick={() =>
                  createPlaylist('Favorites Mix', filteredVideos.map((v) => v.id))
                }
                className="min-h-[42px] sm:min-h-[40px] px-3.5 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold"
              >
                Save as Playlist
              </button>
            </>
          )}

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Sort videos"
            className="min-h-[42px] sm:min-h-[40px] flex-1 sm:flex-initial min-w-[130px] px-3 py-2 rounded-xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 text-xs font-medium outline-none"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="name-asc">Name A–Z</option>
            <option value="name-desc">Name Z–A</option>
            <option value="largest">Largest File</option>
            <option value="smallest">Smallest File</option>
            <option value="longest">Longest Duration</option>
            <option value="shortest">Shortest Duration</option>
            <option value="resolution">Highest Resolution</option>
          </select>

          <button
            onClick={() => setShowFilters((s) => !s)}
            className={`min-h-[42px] sm:min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
              showFilters
                ? 'bg-[#5145E5] text-white border-[#5145E5]'
                : 'bg-white dark:bg-[#1B1D26] border-black/10 dark:border-white/10'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Filter
          </button>

          <button
            onClick={() => {
              setSelectMode((s) => !s);
              setSelectedIds([]);
            }}
            className={`min-h-[42px] sm:min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
              selectMode
                ? 'bg-[#5145E5] text-white border-[#5145E5]'
                : 'bg-white dark:bg-[#1B1D26] border-black/10 dark:border-white/10'
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            Select
          </button>

          <div className="inline-flex rounded-xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 p-0.5">
            <button
              onClick={() => updatePreferences({ layoutMode: 'grid' })}
              aria-label="Grid layout"
              className={`min-h-[38px] min-w-[38px] sm:min-h-[34px] sm:min-w-[34px] rounded-lg flex items-center justify-center ${
                preferences.layoutMode === 'grid'
                  ? 'bg-[#5145E5] text-white'
                  : 'text-[#6E7080] dark:text-[#A8AAB8]'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => updatePreferences({ layoutMode: 'list' })}
              aria-label="List layout"
              className={`min-h-[38px] min-w-[38px] sm:min-h-[34px] sm:min-w-[34px] rounded-lg flex items-center justify-center ${
                preferences.layoutMode === 'list'
                  ? 'bg-[#5145E5] text-white'
                  : 'text-[#6E7080] dark:text-[#A8AAB8]'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      {showFilters && (
        <div className="p-4 rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-[#6E7080] dark:text-[#A8AAB8] mb-1">Format</label>
              <select
                value={filters.format}
                onChange={(e) => setFilters((f) => ({ ...f, format: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-xs"
              >
                <option value="all">All Formats</option>
                {availableFormats.map((fmt) => (
                  <option key={fmt} value={fmt}>
                    {fmt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#6E7080] dark:text-[#A8AAB8] mb-1">
                Resolution
              </label>
              <select
                value={filters.resolution}
                onChange={(e) => setFilters((f) => ({ ...f, resolution: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-xs"
              >
                <option value="all">All Resolutions &amp; Audio</option>
                <option value="4K">4K Ultra HD</option>
                <option value="1440p">1440p QHD</option>
                <option value="1080p">1080p Full HD</option>
                <option value="720p">720p HD</option>
                <option value="SD">SD / Other</option>
                <option value="Audio">Audio Only</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#6E7080] dark:text-[#A8AAB8] mb-1">Folder</label>
              <select
                value={filters.folderId}
                onChange={(e) => setFilters((f) => ({ ...f, folderId: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-xs"
              >
                <option value="all">All Folders</option>
                {folders
                  .filter((fl) => !fl.isHidden && !fl.isExcluded)
                  .map((fl) => (
                    <option key={fl.id} value={fl.id}>
                      {fl.name}
                    </option>
                  ))}
              </select>
            </div>

            <div className="flex items-end gap-2">
              <button
                onClick={() => {
                  setFilters({
                    format: 'all',
                    resolution: 'all',
                    folderId: 'all',
                    favoritesOnly: mode === 'favorites',
                    recentlyPlayedOnly: false,
                  });
                  setSearchQuery('');
                }}
                className="h-9 px-4 rounded-lg border border-black/10 dark:border-white/10 text-xs font-semibold"
              >
                Reset Filters
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-black/6 dark:border-white/6 text-xs">
            {mode !== 'favorites' && (
              <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={filters.favoritesOnly}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, favoritesOnly: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#5145E5]"
                />
                Favorites Only
              </label>
            )}
            <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
              <input
                type="checkbox"
                checked={filters.recentlyPlayedOnly}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, recentlyPlayedOnly: e.target.checked }))
                }
                className="w-4 h-4 accent-[#5145E5]"
              />
              Recently Played Only
            </label>
          </div>
        </div>
      )}

      {/* Multi-Select Batch Toolbar */}
      {selectMode && (
        <div className="p-3.5 rounded-2xl bg-[#5145E5] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={handleSelectAll}
              className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold"
            >
              {selectedIds.length === filteredVideos.length ? 'Deselect All' : 'Select All'}
            </button>
            <span className="text-xs font-mono-nums">{selectedIds.length} selected</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              disabled={selectedIds.length === 0}
              onClick={() => onOpenPlaylistModal(selectedIds)}
              className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <ListPlus className="w-3.5 h-3.5" /> Add to Playlist
            </button>
            <button
              disabled={selectedIds.length === 0}
              onClick={handleBatchFavorite}
              className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <Heart className="w-3.5 h-3.5" /> Favorite
            </button>
            <button
              disabled={selectedIds.length === 0}
              onClick={() => onOpenMoveModal(selectedIds)}
              className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <FolderInput className="w-3.5 h-3.5" /> Move
            </button>
            <button
              disabled={selectedIds.length === 0}
              onClick={handleBatchDelete}
              className="px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-600 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" /> Trash
            </button>
            <button
              onClick={() => {
                setSelectMode(false);
                setSelectedIds([]);
              }}
              aria-label="Exit selection mode"
              className="p-1.5 rounded-lg hover:bg-white/15"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Results */}
      {filteredVideos.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 p-10 text-center">
          <Film className="w-10 h-10 mx-auto text-[#6E7080] dark:text-[#A8AAB8] mb-3" />
          <h2 className="font-display text-lg font-bold">
            {mode === 'favorites'
              ? 'No Favorite Videos Yet'
              : videos.length === 0
                ? 'Waiting for Account-Device Videos'
                : 'No Matching Videos'}
          </h2>
          <p className="text-sm text-[#6E7080] dark:text-[#A8AAB8] mt-1 max-w-md mx-auto">
            {searchQuery
              ? 'Try another search term or clear your active filters.'
              : mode === 'favorites'
                ? 'Tap the heart icon on any video card to save it to Favorites.'
                : videos.length === 0
                  ? 'Videos stored on the device(s) used to create or sign into your account are discovered and listed automatically.'
                  : 'Clear your active filters to view all videos.'}
          </p>
          {videos.length === 0 && !profile.signedIn && mode === 'all' ? (
            <div className="mt-5 flex justify-center">
              <button
                type="button"
                onClick={() => setRoute('account')}
                className="px-5 py-2.5 rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-xs font-semibold inline-flex items-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                Sign In / Create Account
              </button>
            </div>
          ) : (
            (searchQuery ||
              filters.format !== 'all' ||
              filters.resolution !== 'all' ||
              filters.folderId !== 'all' ||
              filters.recentlyPlayedOnly ||
              (mode !== 'favorites' && filters.favoritesOnly)) && (
              <div className="mt-5">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFilters({
                      format: 'all',
                      resolution: 'all',
                      folderId: 'all',
                      favoritesOnly: mode === 'favorites',
                      recentlyPlayedOnly: false,
                    });
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#5145E5] text-white text-xs font-semibold"
                >
                  Clear Search &amp; Filters
                </button>
              </div>
            )
          )}
        </div>
      ) : preferences.layoutMode === 'list' ? (
        <div className="space-y-2.5">
          {filteredVideos.map((v) => (
            <VideoCard
              key={v.id}
              video={v}
              queue={filteredVideos}
              layout="list"
              selectable={selectMode}
              selected={selectedIds.includes(v.id)}
              onToggleSelect={toggleSelect}
              onAddToPlaylistClick={(id) => onOpenPlaylistModal([id])}
              onMoveClick={(id) => onOpenMoveModal([id])}
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4">
          {filteredVideos.map((v) => (
            <VideoCard
              key={v.id}
              video={v}
              queue={filteredVideos}
              layout="grid"
              selectable={selectMode}
              selected={selectedIds.includes(v.id)}
              onToggleSelect={toggleSelect}
              onAddToPlaylistClick={(id) => onOpenPlaylistModal([id])}
              onMoveClick={(id) => onOpenMoveModal([id])}
            />
          ))}
        </div>
      )}
    </div>
  );
};
