import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Cast,
  Clock,
  Disc3,
  Download,
  Folder,
  FolderInput,
  Heart,
  Info,
  ListMusic,
  ListPlus,
  Lock,
  LogIn,
  Menu,
  Moon,
  MoreVertical,
  Music,
  Play,
  RefreshCw,
  Search,
  Shuffle,
  Smartphone,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { VideoItem } from '../types/vdplayer';
import { formatBytes, formatDuration, isAudioMedia } from '../utils/formatters';

interface MusicViewProps {
  onOpenPlaylistModal: (videoIds: string[]) => void;
  onOpenMoveModal: (videoIds: string[]) => void;
  onOpenMobileDrawer?: () => void;
}

type MusicTab = 'tracks' | 'folders';
type MusicSort = 'newest' | 'name' | 'duration';

export const MusicView: React.FC<MusicViewProps> = ({
  onOpenPlaylistModal,
  onOpenMoveModal,
  onOpenMobileDrawer,
}) => {
  const {
    videos,
    folders,
    playlists,
    preferences,
    updatePreferences,
    setRoute,
    playVideo,
    toggleFavorite,
    moveToTrash,
    moveVideoToPrivate,
    vaultConfig,
    vaultUnlocked,
    setInspectedVideo,
    setCastDialogOpen,
    isScanning,
    runAutomaticDeviceDiscovery,
    currentDeviceInfo,
    accountDevices,
    profile,
    showToast,
  } = usePlayer();

  const [tab, setTab] = useState<MusicTab>('tracks');
  const [sortBy, setSortBy] = useState<MusicSort>('newest');
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [localQuery, setLocalQuery] = useState('');
  const [topMenuOpen, setTopMenuOpen] = useState(false);
  const [openTrackMenuId, setOpenTrackMenuId] = useState<string | null>(null);
  const topMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!topMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (topMenuRef.current && !topMenuRef.current.contains(e.target as Node)) {
        setTopMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [topMenuOpen]);

  useEffect(() => {
    if (!openTrackMenuId) return;
    const onDocClick = () => setOpenTrackMenuId(null);
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [openTrackMenuId]);

  const isDark =
    preferences.theme === 'dark' ||
    (preferences.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const visibleFolderIds = useMemo(
    () =>
      new Set(folders.filter((f) => !f.isHidden && !f.isExcluded).map((f) => f.id)),
    [folders]
  );

  const visibleAudio = useMemo(
    () =>
      videos.filter(
        (v) =>
          isAudioMedia(v) &&
          (visibleFolderIds.has(v.folderId) || v.folderId === 'folder-streams')
      ),
    [videos, visibleFolderIds]
  );

  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recentAddedCount = useMemo(
    () => visibleAudio.filter((v) => v.createdAt >= sevenDaysAgo).length,
    [visibleAudio, sevenDaysAgo]
  );

  const favoriteAudio = useMemo(
    () => visibleAudio.filter((v) => v.isFavorite),
    [visibleAudio]
  );

  const audioFolders = useMemo(() => {
    return folders
      .filter((f) => !f.isHidden && !f.isExcluded)
      .map((f) => ({
        folder: f,
        tracks: visibleAudio.filter((v) => v.folderId === f.id),
      }))
      .filter((entry) => entry.tracks.length > 0);
  }, [folders, visibleAudio]);

  const displayedTracks = useMemo(() => {
    const q = localQuery.trim().toLowerCase();
    const base = selectedFolderId
      ? visibleAudio.filter((v) => v.folderId === selectedFolderId)
      : visibleAudio;

    const filtered = q
      ? base.filter((v) =>
          `${v.title} ${v.artist || ''} ${v.folderName} ${v.extension}`
            .toLowerCase()
            .includes(q)
        )
      : base;

    return [...filtered].sort((a, b) => {
      if (sortBy === 'name') return a.title.localeCompare(b.title);
      if (sortBy === 'duration') return b.duration - a.duration;
      return b.createdAt - a.createdAt;
    });
  }, [visibleAudio, selectedFolderId, localQuery, sortBy]);

  const activeFolderObj = selectedFolderId
    ? folders.find((f) => f.id === selectedFolderId) || null
    : null;

  const handleShufflePlay = () => {
    if (displayedTracks.length === 0) return;
    const shuffled = [...displayedTracks].sort(() => Math.random() - 0.5);
    playVideo(shuffled[0], shuffled, true);
  };

  const handleMoveToPrivate = async (track: VideoItem) => {
    setOpenTrackMenuId(null);
    if (!vaultConfig.isConfigured || !vaultUnlocked) {
      showToast('Unlock Private Folder first to protect tracks', 'info');
      setRoute('private');
      return;
    }
    await moveVideoToPrivate(track.id);
  };

  return (
    <div className="space-y-5">
      {/* Top Header matching Home Dashboard aesthetic */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {onOpenMobileDrawer && (
            <button
              type="button"
              onClick={onOpenMobileDrawer}
              aria-label="Open navigation menu"
              className="md:hidden min-h-[44px] min-w-[44px] -ml-2 rounded-xl flex items-center justify-center text-[#191A23] dark:text-white hover:bg-black/5 dark:hover:bg-white/5"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight truncate">
            Music
          </h1>
        </div>

        <div className="flex items-center gap-1 shrink-0" ref={topMenuRef}>
          <button
            type="button"
            onClick={() => setCastDialogOpen(true)}
            aria-label="Cast audio to TV or speaker"
            title="Cast to TV"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#191A23] dark:text-white hover:bg-black/5 dark:hover:bg-white/5"
          >
            <Cast className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen((s) => !s)}
            aria-label="Search music"
            title="Search music"
            className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors ${
              searchOpen
                ? 'bg-[#22C55E]/15 text-[#22C55E]'
                : 'text-[#191A23] dark:text-white hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            <Search className="w-5 h-5" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setTopMenuOpen((o) => !o)}
              aria-label="More music options"
              className="min-h-[44px] min-w-[44px] -mr-1 rounded-xl flex items-center justify-center text-[#191A23] dark:text-white hover:bg-black/5 dark:hover:bg-white/5"
            >
              <MoreVertical className="w-5 h-5" />
            </button>

            {topMenuOpen && (
              <div className="absolute right-0 top-12 z-40 w-52 rounded-2xl bg-white dark:bg-[#242427] border border-black/10 dark:border-white/10 shadow-2xl py-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setTopMenuOpen(false);
                    runAutomaticDeviceDiscovery({ fromUserGesture: true, requestPermissions: true });
                  }}
                  className="w-full px-4 py-2.5 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                >
                  <RefreshCw className="w-4 h-4 text-[#22C55E]" />
                  Refresh Music Scan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTopMenuOpen(false);
                    updatePreferences({ theme: isDark ? 'light' : 'dark' });
                  }}
                  className="w-full px-4 py-2.5 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                >
                  {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  {isDark ? 'Light Theme' : 'Dark Theme'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTopMenuOpen(false);
                    setRoute('playlists');
                  }}
                  className="w-full px-4 py-2.5 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                >
                  <ListMusic className="w-4 h-4" /> Playlists
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTopMenuOpen(false);
                    setRoute('settings');
                  }}
                  className="w-full px-4 py-2.5 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                >
                  <Disc3 className="w-4 h-4" /> Audio &amp; EQ Settings
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Collapsible Search Input */}
      {searchOpen && (
        <div className="relative">
          <Search className="w-4 h-4 text-[#6E7080] dark:text-[#A8AAB8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={localQuery}
            onChange={(e) => setLocalQuery(e.target.value)}
            placeholder="Search songs, artists, albums, folders..."
            autoFocus
            className="w-full h-11 pl-10 pr-10 rounded-xl bg-white dark:bg-[#242427] border border-black/10 dark:border-white/10 text-sm outline-none focus:border-[#22C55E]"
          />
          {localQuery && (
            <button
              type="button"
              onClick={() => setLocalQuery('')}
              aria-label="Clear music search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#6E7080] hover:text-[#191A23] dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Horizontal Quick Action Buttons Strip */}
      <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={() => {
            setSelectedFolderId(null);
            setTab('tracks');
          }}
          className={`min-h-[42px] px-4 py-2 rounded-full border text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
            tab === 'tracks' && !selectedFolderId
              ? 'bg-[#22C55E]/15 border-[#22C55E]/50 text-[#16A34A] dark:text-[#22C55E]'
              : 'bg-white dark:bg-[#242427] border-black/8 dark:border-white/6 hover:border-[#22C55E]/50'
          }`}
        >
          <Music className="w-4 h-4 text-[#22C55E]" />
          All Songs ({visibleAudio.length})
        </button>

        <button
          type="button"
          onClick={() => setRoute('favorites')}
          className="min-h-[42px] px-4 py-2 rounded-full bg-white dark:bg-[#242427] border border-black/8 dark:border-white/6 hover:border-[#22C55E]/50 text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <Heart className="w-4 h-4 text-[#6E7080] dark:text-[#A8AAB8]" />
          Favorites ({favoriteAudio.length})
        </button>

        <button
          type="button"
          onClick={() => setRoute('streaming')}
          className="min-h-[42px] px-4 py-2 rounded-full bg-white dark:bg-[#242427] border border-black/8 dark:border-white/6 hover:border-[#22C55E]/50 text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <Download className="w-4 h-4 text-[#6E7080] dark:text-[#A8AAB8]" />
          Downloader
        </button>

        <button
          type="button"
          onClick={() => setRoute('trash')}
          className="min-h-[42px] px-4 py-2 rounded-full bg-white dark:bg-[#242427] border border-black/8 dark:border-white/6 hover:border-[#22C55E]/50 text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <Trash2 className="w-4 h-4 text-[#6E7080] dark:text-[#A8AAB8]" />
          Trash
        </button>
      </div>

      {/* Empty Automatic Account-Device Audio Discovery Card */}
      {visibleAudio.length === 0 ? (
        <section className="rounded-2xl bg-white dark:bg-[#242427] border border-black/8 dark:border-white/8 p-5 sm:p-8 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#22C55E]/15 text-[#22C55E] flex items-center justify-center mb-4">
            {isScanning ? (
              <RefreshCw className="w-7 h-7 animate-spin" />
            ) : (
              <Music className="w-7 h-7" />
            )}
          </div>
          <h2 className="font-display text-xl font-bold">
            {isScanning
              ? 'Discovering Device Music...'
              : 'Automatic Account & Device Music Listing'}
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-[#6E7080] dark:text-[#A8AAB8] max-w-lg mx-auto leading-relaxed">
            Playable audio tracks (MP3, WAV, FLAC, AAC, M4A, OGG) stored on the device(s) used
            for your account are discovered and listed here automatically.
          </p>

          <div className="mt-5 max-w-md mx-auto p-3.5 rounded-xl bg-[#F7F7FC] dark:bg-[#141416] border border-black/8 dark:border-white/8 text-left space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold flex items-center gap-2 truncate">
                <Smartphone className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
                {currentDeviceInfo.deviceName}
              </span>
              <span className="font-mono-nums text-[#6E7080] dark:text-[#A8AAB8] shrink-0">
                {currentDeviceInfo.platform}
              </span>
            </div>
            {profile.signedIn && accountDevices.length > 0 && (
              <div className="pt-2 border-t border-black/6 dark:border-white/6 space-y-1">
                {accountDevices.map((dev) => (
                  <div
                    key={dev.deviceId}
                    className="flex items-center justify-between gap-2 text-xs text-[#6E7080] dark:text-[#A8AAB8]"
                  >
                    <span className="truncate">{dev.deviceName}</span>
                    <span className="font-mono-nums shrink-0">{dev.videoCount} media items</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {!profile.signedIn && (
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={() => setRoute('account')}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                Sign In / Create Account
              </button>
            </div>
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Primary Music Content */}
          <div className="lg:col-span-8 space-y-4">
            {/* Controls Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {activeFolderObj && (
                  <button
                    type="button"
                    onClick={() => setSelectedFolderId(null)}
                    aria-label="All music folders"
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-white dark:bg-[#242427] border border-black/8 dark:border-white/8 flex items-center justify-center"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                )}

                <div className="inline-flex rounded-xl bg-white dark:bg-[#242427] border border-black/8 dark:border-white/8 p-1">
                  <button
                    type="button"
                    onClick={() => setTab('tracks')}
                    className={`min-h-[34px] px-3.5 rounded-lg text-xs font-semibold transition-colors ${
                      tab === 'tracks'
                        ? 'bg-[#22C55E] text-white'
                        : 'text-[#6E7080] dark:text-[#A8AAB8]'
                    }`}
                  >
                    Tracks
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFolderId(null);
                      setTab('folders');
                    }}
                    className={`min-h-[34px] px-3.5 rounded-lg text-xs font-semibold transition-colors ${
                      tab === 'folders'
                        ? 'bg-[#22C55E] text-white'
                        : 'text-[#6E7080] dark:text-[#A8AAB8]'
                    }`}
                  >
                    Folders ({audioFolders.length})
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {displayedTracks.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => playVideo(displayedTracks[0], displayedTracks, true)}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5 fill-white" />
                      Play All
                    </button>
                    <button
                      type="button"
                      onClick={handleShufflePlay}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#242427] border border-black/8 dark:border-white/8 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#22C55E]"
                    >
                      <Shuffle className="w-3.5 h-3.5 text-[#22C55E]" />
                      Shuffle
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setSortBy((s) =>
                      s === 'newest' ? 'name' : s === 'name' ? 'duration' : 'newest'
                    )
                  }
                  title={`Sort: ${sortBy}`}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-white dark:bg-[#242427] border border-black/8 dark:border-white/8 text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span className="capitalize">{sortBy}</span>
                </button>
              </div>
            </div>

            {activeFolderObj && (
              <div className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#242427] border border-black/8 dark:border-white/8 flex items-center justify-between text-xs">
                <span className="font-semibold flex items-center gap-2 truncate">
                  <Folder className="w-4 h-4 text-[#22C55E]" />
                  {activeFolderObj.name}
                </span>
                <span className="font-mono-nums text-[#6E7080] dark:text-[#A8AAB8]">
                  {displayedTracks.length} track{displayedTracks.length === 1 ? '' : 's'}
                </span>
              </div>
            )}

            {tab === 'folders' ? (
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFolderId(null);
                    setTab('tracks');
                  }}
                  className="w-full min-h-[56px] px-2 py-2.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-3.5 text-left"
                >
                  <div className="w-11 h-11 rounded-xl bg-[#E8E8F0] dark:bg-[#2C2C30] flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5 text-[#6E7080] dark:text-[#A8AAB8]" />
                  </div>
                  <div className="min-w-0 flex items-baseline gap-2.5">
                    <span className="text-base font-medium truncate">Recent</span>
                    <span className="text-xs font-medium text-[#22C55E] tabular-nums">
                      {recentAddedCount > 0 ? recentAddedCount : visibleAudio.length} song
                      {(recentAddedCount > 0 ? recentAddedCount : visibleAudio.length) === 1
                        ? ''
                        : 's'}{' '}
                      added
                    </span>
                  </div>
                </button>

                {audioFolders.map(({ folder, tracks }) => (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => {
                      setSelectedFolderId(folder.id);
                      setTab('tracks');
                    }}
                    className="w-full min-h-[56px] px-2 py-2.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-between gap-3 text-left"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-[#E8E8F0] dark:bg-[#2C2C30] flex items-center justify-center shrink-0">
                        <Folder className="w-5 h-5 text-[#6E7080] dark:text-[#A8AAB8] fill-current" />
                      </div>
                      <div className="min-w-0 flex items-baseline gap-2.5">
                        <span className="text-base font-medium truncate">{folder.name}</span>
                        <span className="text-xs text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums shrink-0">
                          {tracks.length}
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            ) : displayedTracks.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#242427] border border-black/8 dark:border-white/8 p-8 text-center">
                <p className="text-sm font-semibold">No Matching Songs</p>
                <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mt-1">
                  Try another search query or switch back to all songs.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-black/5 dark:divide-white/6 rounded-2xl bg-white dark:bg-[#242427] border border-black/6 dark:border-white/6">
                {displayedTracks.map((track) => {
                  const menuOpen = openTrackMenuId === track.id;
                  return (
                    <div
                      key={track.id}
                      className="relative px-3 sm:px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-black/[0.025] dark:hover:bg-white/[0.03]"
                    >
                      <button
                        type="button"
                        onClick={() => playVideo(track, displayedTracks)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-[#141416] shrink-0 flex items-center justify-center">
                          {track.thumbnailDataUrl ? (
                            <img
                              src={track.thumbnailDataUrl}
                              alt={track.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Music className="w-5 h-5 text-[#22C55E]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold truncate">{track.title}</p>
                          <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] truncate mt-0.5 font-mono-nums">
                            {track.artist || track.folderName} · {formatDuration(track.duration)} ·{' '}
                            {track.extension} · {formatBytes(track.sizeBytes)}
                          </p>
                        </div>
                      </button>

                      <div
                        className="flex items-center gap-0.5 shrink-0"
                        onMouseDown={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => toggleFavorite(track.id)}
                          aria-label={
                            track.isFavorite ? 'Remove from favorites' : 'Add to favorites'
                          }
                          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5"
                        >
                          <Heart
                            className={`w-4 h-4 ${
                              track.isFavorite
                                ? 'fill-rose-500 text-rose-500'
                                : 'text-[#6E7080] dark:text-[#A8AAB8]'
                            }`}
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setOpenTrackMenuId((id) => (id === track.id ? null : track.id))
                          }
                          aria-label={`Options for ${track.title}`}
                          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#6E7080] dark:text-[#A8AAB8] hover:bg-black/5 dark:hover:bg-white/5"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                      </div>

                      {menuOpen && (
                        <div
                          onMouseDown={(e) => e.stopPropagation()}
                          className="absolute right-3 top-12 z-40 w-48 rounded-xl bg-white dark:bg-[#1E1E22] border border-black/10 dark:border-white/10 shadow-2xl py-1.5 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setOpenTrackMenuId(null);
                              playVideo(track, displayedTracks);
                            }}
                            className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                          >
                            <Play className="w-3.5 h-3.5" /> Play Now
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenTrackMenuId(null);
                              onOpenPlaylistModal([track.id]);
                            }}
                            className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                          >
                            <ListPlus className="w-3.5 h-3.5" /> Add to Playlist
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenTrackMenuId(null);
                              toggleFavorite(track.id);
                            }}
                            className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                          >
                            <Heart className="w-3.5 h-3.5" />{' '}
                            {track.isFavorite ? 'Remove Favorite' : 'Favorite'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenTrackMenuId(null);
                              onOpenMoveModal([track.id]);
                            }}
                            className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                          >
                            <FolderInput className="w-3.5 h-3.5" /> Move to Folder
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveToPrivate(track)}
                            className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                          >
                            <Lock className="w-3.5 h-3.5" /> Private Folder
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenTrackMenuId(null);
                              setInspectedVideo(track);
                            }}
                            className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                          >
                            <Info className="w-3.5 h-3.5" /> Media Info
                          </button>
                          <div className="my-1 border-t border-black/5 dark:border-white/5" />
                          <button
                            type="button"
                            onClick={() => {
                              setOpenTrackMenuId(null);
                              moveToTrash([track.id]);
                            }}
                            className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-rose-500/10 text-rose-500 text-left"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Move to Trash
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Overview Column on Large Desktop */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl bg-white dark:bg-[#242427] border border-black/6 dark:border-white/6 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold">Music Summary</h2>
                <Disc3 className="w-4 h-4 text-[#22C55E]" />
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#6E7080] dark:text-[#A8AAB8]">Total Tracks</span>
                  <span className="font-mono-nums font-semibold">{visibleAudio.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E7080] dark:text-[#A8AAB8]">Audio Folders</span>
                  <span className="font-mono-nums font-semibold">{audioFolders.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E7080] dark:text-[#A8AAB8]">Favorite Songs</span>
                  <span className="font-mono-nums font-semibold">{favoriteAudio.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E7080] dark:text-[#A8AAB8]">Audio Storage</span>
                  <span className="font-mono-nums font-semibold">
                    {formatBytes(visibleAudio.reduce((a, v) => a + (v.sizeBytes || 0), 0))}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#242427] border border-black/6 dark:border-white/6 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold">Playlists</h2>
                <button
                  type="button"
                  onClick={() => setRoute('playlists')}
                  className="text-xs font-semibold text-[#22C55E]"
                >
                  Open All
                </button>
              </div>
              {playlists.length === 0 ? (
                <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8]">
                  Create a playlist from any track menu to queue custom mixes.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {playlists.slice(0, 4).map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => setRoute('playlists')}
                      className="w-full px-3 py-2 rounded-xl flex items-center justify-between text-xs hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      <span className="truncate font-medium">{pl.name}</span>
                      <span className="font-mono-nums text-[#6E7080] dark:text-[#A8AAB8]">
                        {pl.videoIds.length}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
