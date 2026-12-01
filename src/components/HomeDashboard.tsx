import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Cast,
  Clock,
  Download,
  EyeOff,
  Film,
  Folder,
  FolderCog,
  HardDrive,
  Heart,
  HelpCircle,
  ListPlus,
  ListVideo,
  Lock,
  LogIn,
  Menu,
  Moon,
  MoreVertical,
  Music,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Settings,
  Smartphone,
  Sun,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { formatBytes, formatDuration, isAudioMedia } from '../utils/formatters';
import { ConfirmModal } from './ActionModals';

interface HomeDashboardProps {
  onOpenPlaylistModal: (videoIds: string[]) => void;
  onOpenMoveModal: (videoIds: string[]) => void;
  onOpenMobileDrawer?: () => void;
}

type FolderSortMode = 'name' | 'count' | 'recent';

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  onOpenPlaylistModal,
  onOpenMobileDrawer,
}) => {
  const {
    videos,
    folders,
    playlists,
    history,
    preferences,
    updatePreferences,
    storageEstimate,
    setRoute,
    setPendingFolderId,
    setSearchQuery,
    playVideo,
    removeContinueWatching,
    createPlaylist,
    renameFolder,
    deleteFolder,
    toggleFolderHidden,
    runAutomaticDeviceDiscovery,
    setCastDialogOpen,
    isScanning,
    currentDeviceInfo,
    accountDevices,
    profile,
  } = usePlayer();

  const [folderSort, setFolderSort] = useState<FolderSortMode>('name');
  const [searchOpen, setSearchOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState('');
  const [topMenuOpen, setTopMenuOpen] = useState(false);
  const [openFolderMenuId, setOpenFolderMenuId] = useState<string | null>(null);
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [draftFolderName, setDraftFolderName] = useState('');
  const [confirmDeleteFolder, setConfirmDeleteFolder] = useState<{
    id: string;
    name: string;
    count: number;
  } | null>(null);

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
    if (!openFolderMenuId) return;
    const onDocClick = () => setOpenFolderMenuId(null);
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [openFolderMenuId]);

  const isDark =
    preferences.theme === 'dark' ||
    (preferences.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const visibleFolderIds = useMemo(
    () => new Set(folders.filter((f) => !f.isHidden && !f.isExcluded).map((f) => f.id)),
    [folders]
  );

  const visibleVideos = useMemo(
    () =>
      videos.filter(
        (v) =>
          !isAudioMedia(v) &&
          (visibleFolderIds.has(v.folderId) || v.folderId === 'folder-streams')
      ),
    [videos, visibleFolderIds]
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

  const recentVideos = useMemo(
    () => [...visibleVideos].sort((a, b) => b.createdAt - a.createdAt).slice(0, 10),
    [visibleVideos]
  );

  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recentAddedCount = useMemo(
    () => visibleVideos.filter((v) => v.createdAt >= sevenDaysAgo).length,
    [visibleVideos, sevenDaysAgo]
  );

  const continueWatching = useMemo(
    () =>
      preferences.continueWatchingEnabled
        ? visibleVideos
            .filter(
              (v) =>
                v.playbackPosition > 0.5 &&
                (v.duration === 0 || v.playbackPosition < v.duration * 0.96)
            )
            .sort((a, b) => (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0))
        : [],
    [preferences.continueWatchingEnabled, visibleVideos]
  );

  const folderEntries = useMemo(() => {
    const q = localSearch.trim().toLowerCase();
    const list = folders
      .filter((f) => !f.isHidden && !f.isExcluded)
      .map((f) => {
        const folderVideos = visibleVideos.filter((v) => v.folderId === f.id);
        const latestAt = folderVideos.reduce((mx, v) => Math.max(mx, v.createdAt), f.createdAt || 0);
        return {
          folder: f,
          videos: folderVideos,
          count: folderVideos.length,
          latestAt,
        };
      })
      .filter((entry) => {
        if (!q) return entry.count > 0 || folders.filter((f) => !f.isHidden).length <= 8;
        return entry.folder.name.toLowerCase().includes(q);
      });

    list.sort((a, b) => {
      if (folderSort === 'count') return b.count - a.count || a.folder.name.localeCompare(b.folder.name);
      if (folderSort === 'recent') return b.latestAt - a.latestAt;
      return a.folder.name.localeCompare(b.folder.name);
    });
    return list;
  }, [folders, visibleVideos, localSearch, folderSort]);

  const totalLibraryBytes = useMemo(
    () => [...visibleVideos, ...visibleAudio].reduce((acc, v) => acc + (v.sizeBytes || 0), 0),
    [visibleVideos, visibleAudio]
  );

  const handleCycleFolderSort = () => {
    setFolderSort((prev) => (prev === 'name' ? 'count' : prev === 'count' ? 'recent' : 'name'));
  };

  const handleInlineSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (localSearch.trim()) {
      setSearchQuery(localSearch.trim());
      setRoute('all-videos');
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent, folderId: string) => {
    e.preventDefault();
    if (draftFolderName.trim()) {
      await renameFolder(folderId, draftFolderName.trim());
    }
    setRenamingFolderId(null);
  };

  return (
    <div className="space-y-5">
      {/* Top Bar matching Video Home screenshot */}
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
            Video
          </h1>
        </div>

        <div className="flex items-center gap-1 shrink-0" ref={topMenuRef}>
          <button
            type="button"
            onClick={() => setCastDialogOpen(true)}
            aria-label="Cast to TV"
            title="Cast to TV"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#191A23] dark:text-white hover:bg-black/5 dark:hover:bg-white/5"
          >
            <Cast className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen((s) => !s)}
            aria-label="Search videos and folders"
            title="Search"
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
              aria-label="More options"
              className="min-h-[44px] min-w-[44px] -mr-1 rounded-xl flex items-center justify-center text-[#191A23] dark:text-white hover:bg-black/5 dark:hover:bg-white/5"
            >
              <MoreVertical className="w-5 h-5" />
            </button>

            {topMenuOpen && (
              <div className="absolute right-0 top-12 z-40 w-56 rounded-2xl bg-white dark:bg-[#242427] border border-black/10 dark:border-white/10 shadow-2xl py-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setTopMenuOpen(false);
                    runAutomaticDeviceDiscovery({ fromUserGesture: true, requestPermissions: true });
                  }}
                  className="w-full px-4 py-2.5 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                >
                  <RefreshCw className="w-4 h-4 text-[#22C55E]" />
                  Refresh Media Scan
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
                    setRoute('favorites');
                  }}
                  className="w-full px-4 py-2.5 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                >
                  <Heart className="w-4 h-4" /> Favorites
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTopMenuOpen(false);
                    setRoute('history');
                  }}
                  className="w-full px-4 py-2.5 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                >
                  <Clock className="w-4 h-4" /> Playback History ({history.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTopMenuOpen(false);
                    setRoute('file-manager');
                  }}
                  className="w-full px-4 py-2.5 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                >
                  <FolderCog className="w-4 h-4" /> File Manager
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTopMenuOpen(false);
                    setRoute('account');
                  }}
                  className="w-full px-4 py-2.5 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                >
                  <User className="w-4 h-4" /> {profile.signedIn ? profile.name : 'Account'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTopMenuOpen(false);
                    setRoute('settings');
                  }}
                  className="w-full px-4 py-2.5 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                >
                  <Settings className="w-4 h-4" /> Settings
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTopMenuOpen(false);
                    setRoute('help');
                  }}
                  className="w-full px-4 py-2.5 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                >
                  <HelpCircle className="w-4 h-4" /> Help &amp; Support
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Collapsible Search Bar */}
      {searchOpen && (
        <form onSubmit={handleInlineSearchSubmit} className="relative">
          <Search className="w-4 h-4 text-[#6E7080] dark:text-[#A8AAB8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Filter folders or press Enter to search all videos & music..."
            autoFocus
            className="w-full h-11 pl-10 pr-10 rounded-xl bg-white dark:bg-[#242427] border border-black/10 dark:border-white/10 text-sm outline-none focus:border-[#22C55E]"
          />
          {localSearch && (
            <button
              type="button"
              onClick={() => setLocalSearch('')}
              aria-label="Clear filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#6E7080] hover:text-[#191A23] dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </form>
      )}

      {/* Horizontal Quick Action Row (All Videos, Downloader, Privacy, Trash) */}
      <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={() => setRoute('all-videos')}
          className="min-h-[42px] px-4 py-2 rounded-full bg-white dark:bg-[#242427] border border-black/8 dark:border-white/6 hover:border-[#22C55E]/50 text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <Film className="w-4 h-4 text-[#6E7080] dark:text-[#A8AAB8]" />
          All Videos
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
          onClick={() => setRoute('private')}
          className="min-h-[42px] px-4 py-2 rounded-full bg-white dark:bg-[#242427] border border-black/8 dark:border-white/6 hover:border-[#22C55E]/50 text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <Lock className="w-4 h-4 text-[#6E7080] dark:text-[#A8AAB8]" />
          Privacy
        </button>

        <button
          type="button"
          onClick={() => setRoute('trash')}
          className="min-h-[42px] px-4 py-2 rounded-full bg-white dark:bg-[#242427] border border-black/8 dark:border-white/6 hover:border-[#22C55E]/50 text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <Trash2 className="w-4 h-4 text-[#6E7080] dark:text-[#A8AAB8]" />
          Trash
        </button>

        <button
          type="button"
          onClick={() => setRoute('music')}
          className="hidden sm:inline-flex min-h-[42px] px-4 py-2 rounded-full bg-white dark:bg-[#242427] border border-black/8 dark:border-white/6 hover:border-[#22C55E]/50 text-xs sm:text-sm font-medium items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <Music className="w-4 h-4 text-[#22C55E]" />
          Music ({visibleAudio.length})
        </button>
      </div>

      {/* Empty Library Automatic Account-Device Discovery Card */}
      {visibleVideos.length === 0 ? (
        <section className="rounded-2xl bg-white dark:bg-[#242427] border border-black/8 dark:border-white/8 p-5 sm:p-8 text-center">
          <div className="w-12 h-12 sm:w-14 sm:h-14 mx-auto rounded-2xl bg-[#22C55E]/15 text-[#22C55E] flex items-center justify-center mb-4">
            {isScanning ? (
              <RefreshCw className="w-6 h-6 sm:w-7 sm:h-7 animate-spin" />
            ) : (
              <Smartphone className="w-6 h-6 sm:w-7 sm:h-7" />
            )}
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold">
            {isScanning
              ? 'Discovering Device Media...'
              : 'Automatic Account & Device Media Listing'}
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-[#6E7080] dark:text-[#A8AAB8] max-w-lg mx-auto leading-relaxed">
            VD Player automatically scans and lists playable videos and music stored on the
            device(s) used to create or sign into your account — no manual adding required.
          </p>

          <div className="mt-5 max-w-md mx-auto p-3.5 rounded-xl bg-[#F7F7FC] dark:bg-[#141416] border border-black/8 dark:border-white/8 text-left space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#191A23] dark:text-white truncate">
                {currentDeviceInfo.deviceName}
              </span>
              <span className="font-mono-nums text-[#6E7080] dark:text-[#A8AAB8] shrink-0">
                {currentDeviceInfo.platform}
              </span>
            </div>
            {profile.signedIn && accountDevices.length > 0 && (
              <div className="pt-2 border-t border-black/6 dark:border-white/6 space-y-1.5">
                <p className="text-[11px] font-semibold text-[#6E7080] dark:text-[#A8AAB8]">
                  Registered Account Devices ({accountDevices.length})
                </p>
                {accountDevices.map((dev) => (
                  <div
                    key={dev.deviceId}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="truncate">
                      {dev.deviceName}
                      {dev.isCreationDevice ? ' · Creation Device' : ''}
                    </span>
                    <span className="font-mono-nums text-[#6E7080] dark:text-[#A8AAB8] shrink-0">
                      {dev.videoCount} items
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {!profile.signedIn && (
              <button
                type="button"
                onClick={() => setRoute('account')}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                Sign In / Create Account
              </button>
            )}
            {visibleAudio.length > 0 && (
              <button
                type="button"
                onClick={() => setRoute('music')}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white dark:bg-[#141416] border border-black/10 dark:border-white/10 hover:border-[#22C55E] text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <Music className="w-4 h-4 text-[#22C55E] shrink-0" />
                Open Music ({visibleAudio.length})
              </button>
            )}
          </div>
        </section>
      ) : (
        <>
          {/* Horizontal Recent Videos Preview Strip (matches screenshot thumbnails with bottom-right ▶ MM:SS) */}
          <section aria-label="Recent videos">
            <div className="flex md:grid md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3 overflow-x-auto md:overflow-visible no-scrollbar pb-1">
              {recentVideos.map((v, idx) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => playVideo(v, visibleVideos)}
                  aria-label={`Play ${v.title}`}
                  className={`group relative aspect-video rounded-xl overflow-hidden bg-[#1D1E22] shrink-0 w-[44%] min-w-[154px] max-w-[205px] md:w-full md:min-w-0 md:max-w-none text-left ${
                    idx >= 5 ? 'md:hidden xl:block' : ''
                  } ${idx >= 5 ? 'xl:hidden' : ''}`}
                >
                  {v.thumbnailDataUrl ? (
                    <img
                      src={v.thumbnailDataUrl}
                      alt={v.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-[#242427]">
                      <Film className="w-6 h-6 text-white/40" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                  <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/55 backdrop-blur-xs text-[11px] font-mono-nums font-semibold text-white inline-flex items-center gap-1 whitespace-nowrap">
                    <Play className="w-2.5 h-2.5 fill-white" />
                    {formatDuration(v.duration)}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Main Responsive Split: Folders List (Left / Full on Mobile) + Utility Rail (Right on Desktop) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Folders Section */}
            <section className="lg:col-span-8 space-y-2">
              <div className="flex items-center justify-between py-1">
                <span className="text-xs font-semibold tracking-wider text-[#6E7080] dark:text-[#A8AAB8] uppercase tabular-nums">
                  {folderEntries.length} FOLDER{folderEntries.length === 1 ? '' : 'S'}
                </span>
                <button
                  type="button"
                  onClick={handleCycleFolderSort}
                  title={`Sort folders (current: ${folderSort})`}
                  aria-label={`Sort folders, currently ${folderSort}`}
                  className="min-h-[40px] px-2 rounded-lg flex items-center gap-1.5 text-xs text-[#6E7080] dark:text-[#A8AAB8] hover:text-[#191A23] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <ArrowUpDown className="w-4 h-4" />
                  <span className="hidden sm:inline capitalize">{folderSort}</span>
                </button>
              </div>

              <div className="space-y-1">
                {/* Recent Row (Clock badge + green "N videos added") */}
                <button
                  type="button"
                  onClick={() => setRoute('all-videos')}
                  className="w-full min-h-[58px] px-2 py-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-3.5 text-left transition-colors"
                >
                  <div className="w-11 h-11 rounded-xl bg-[#E8E8F0] dark:bg-[#2C2C30] flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5 text-[#6E7080] dark:text-[#A8AAB8]" />
                  </div>
                  <div className="min-w-0 flex items-baseline gap-2.5 flex-wrap">
                    <span className="text-base font-medium truncate">Recent</span>
                    <span className="text-xs font-medium text-[#22C55E] tabular-nums whitespace-nowrap">
                      {recentAddedCount > 0 ? recentAddedCount : visibleVideos.length} video
                      {(recentAddedCount > 0 ? recentAddedCount : visibleVideos.length) === 1
                        ? ''
                        : 's'}{' '}
                      added
                    </span>
                  </div>
                </button>

                {/* Folder Rows */}
                {folderEntries.map(({ folder, videos: fVideos, count }) => {
                  const menuOpen = openFolderMenuId === folder.id;
                  return (
                    <div
                      key={folder.id}
                      className="relative min-h-[58px] px-2 py-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-between gap-2 transition-colors"
                    >
                      {renamingFolderId === folder.id ? (
                        <form
                          onSubmit={(e) => handleRenameSubmit(e, folder.id)}
                          className="flex-1 flex items-center gap-2 py-1"
                        >
                          <div className="w-11 h-11 rounded-xl bg-[#E8E8F0] dark:bg-[#2C2C30] flex items-center justify-center shrink-0">
                            <Folder className="w-5 h-5 text-[#6E7080] dark:text-[#A8AAB8] fill-current" />
                          </div>
                          <input
                            value={draftFolderName}
                            onChange={(e) => setDraftFolderName(e.target.value)}
                            autoFocus
                            className="flex-1 min-w-0 h-10 px-3 rounded-lg bg-white dark:bg-[#141416] border border-[#22C55E] text-sm outline-none"
                          />
                          <button
                            type="submit"
                            className="px-3 h-9 rounded-lg bg-[#22C55E] text-white text-xs font-semibold"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingFolderId(null)}
                            className="px-2 h-9 text-xs text-[#6E7080]"
                          >
                            Cancel
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setPendingFolderId(folder.id);
                            setRoute('folders');
                          }}
                          className="flex items-center gap-3.5 min-w-0 flex-1 text-left py-1"
                        >
                          <div className="w-11 h-11 rounded-xl bg-[#E8E8F0] dark:bg-[#2C2C30] flex items-center justify-center shrink-0">
                            <Folder className="w-5 h-5 text-[#6E7080] dark:text-[#A8AAB8] fill-current" />
                          </div>
                          <div className="min-w-0 flex items-baseline gap-2.5">
                            <span className="text-base font-medium truncate">{folder.name}</span>
                            <span className="text-xs text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums shrink-0">
                              {count}
                            </span>
                          </div>
                        </button>
                      )}

                      {renamingFolderId !== folder.id && (
                        <div
                          className="relative shrink-0"
                          onMouseDown={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setOpenFolderMenuId((id) => (id === folder.id ? null : folder.id))
                            }
                            aria-label={`Folder options for ${folder.name}`}
                            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#6E7080] dark:text-[#A8AAB8] hover:bg-black/5 dark:hover:bg-white/5"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {menuOpen && (
                            <div className="absolute right-0 top-11 z-40 w-48 rounded-xl bg-white dark:bg-[#1E1E22] border border-black/10 dark:border-white/10 shadow-2xl py-1.5 text-xs">
                              {fVideos.length > 0 && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenFolderMenuId(null);
                                      playVideo(fVideos[0], fVideos);
                                    }}
                                    className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                                  >
                                    <Play className="w-3.5 h-3.5 text-[#22C55E]" /> Play Folder
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenFolderMenuId(null);
                                      createPlaylist(
                                        folder.name,
                                        fVideos.map((v) => v.id)
                                      );
                                    }}
                                    className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                                  >
                                    <ListPlus className="w-3.5 h-3.5" /> Create Playlist
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenFolderMenuId(null);
                                      onOpenPlaylistModal(fVideos.map((v) => v.id));
                                    }}
                                    className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                                  >
                                    <ListVideo className="w-3.5 h-3.5" /> Add to Playlist
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenFolderMenuId(null);
                                  setRenamingFolderId(folder.id);
                                  setDraftFolderName(folder.name);
                                }}
                                className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                              >
                                <Pencil className="w-3.5 h-3.5" /> Rename Folder
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenFolderMenuId(null);
                                  toggleFolderHidden(folder.id);
                                }}
                                className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
                              >
                                <EyeOff className="w-3.5 h-3.5" /> Hide Folder
                              </button>
                              <div className="my-1 border-t border-black/5 dark:border-white/5" />
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenFolderMenuId(null);
                                  setConfirmDeleteFolder({
                                    id: folder.id,
                                    name: folder.name,
                                    count,
                                  });
                                }}
                                className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-rose-500/10 text-rose-500 text-left"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Delete Folder
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Right Sidebar Rail on Desktop & Tablet (keeps wide screens balanced) */}
            <aside className="lg:col-span-4 space-y-4">
              {/* Continue Watching */}
              {continueWatching.length > 0 && (
                <div className="rounded-2xl bg-white dark:bg-[#242427] border border-black/6 dark:border-white/6 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold">Continue Watching</h2>
                    <button
                      type="button"
                      onClick={() => setRoute('history')}
                      className="text-xs font-semibold text-[#22C55E]"
                    >
                      History
                    </button>
                  </div>
                  <div className="space-y-2.5">
                    {continueWatching.slice(0, 3).map((v) => {
                      const pct =
                        v.duration > 0
                          ? Math.min(100, Math.round((v.playbackPosition / v.duration) * 100))
                          : 0;
                      return (
                        <div key={v.id} className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => playVideo(v, visibleVideos)}
                            className="relative w-24 aspect-video rounded-lg overflow-hidden bg-[#141416] shrink-0"
                          >
                            {v.thumbnailDataUrl && (
                              <img
                                src={v.thumbnailDataUrl}
                                alt={v.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            )}
                            <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/30">
                              <div className="h-full bg-[#22C55E]" style={{ width: `${pct}%` }} />
                            </div>
                          </button>
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => playVideo(v, visibleVideos)}
                              className="text-xs font-semibold truncate block w-full text-left hover:text-[#22C55E]"
                            >
                              {v.title}
                            </button>
                            <p className="text-[11px] text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums mt-0.5">
                              {formatDuration(v.playbackPosition)} / {formatDuration(v.duration)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeContinueWatching(v.id)}
                            aria-label={`Remove ${v.title}`}
                            className="p-1.5 rounded-lg text-[#6E7080] hover:text-rose-500"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Music Snapshot Card */}
              <div className="rounded-2xl bg-white dark:bg-[#242427] border border-black/6 dark:border-white/6 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold flex items-center gap-2">
                    <Music className="w-4 h-4 text-[#22C55E]" />
                    Music Library
                  </h2>
                  <button
                    type="button"
                    onClick={() => setRoute('music')}
                    className="text-xs font-semibold text-[#22C55E]"
                  >
                    Open Music
                  </button>
                </div>
                {visibleAudio.length === 0 ? (
                  <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8]">
                    Device audio files (MP3, WAV, FLAC, M4A, OGG) appear automatically in Music.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {visibleAudio.slice(0, 3).map((song) => (
                      <button
                        key={song.id}
                        type="button"
                        onClick={() => playVideo(song, visibleAudio)}
                        className="w-full p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-2.5 text-left"
                      >
                        <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#141416] shrink-0">
                          {song.thumbnailDataUrl ? (
                            <img
                              src={song.thumbnailDataUrl}
                              alt={song.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <Music className="w-4 h-4 text-[#22C55E]" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold truncate">{song.title}</p>
                          <p className="text-[11px] text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums truncate">
                            {song.artist || song.folderName} · {formatDuration(song.duration)}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Playlists & Storage Summary */}
              <div className="rounded-2xl bg-white dark:bg-[#242427] border border-black/6 dark:border-white/6 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold">Playlists &amp; Storage</h2>
                  <HardDrive className="w-4 h-4 text-[#6E7080] dark:text-[#A8AAB8]" />
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#6E7080] dark:text-[#A8AAB8]">Videos</span>
                    <span className="font-mono-nums font-semibold">{visibleVideos.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6E7080] dark:text-[#A8AAB8]">Music Tracks</span>
                    <span className="font-mono-nums font-semibold">{visibleAudio.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6E7080] dark:text-[#A8AAB8]">Playlists</span>
                    <span className="font-mono-nums font-semibold">{playlists.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6E7080] dark:text-[#A8AAB8]">Library Size</span>
                    <span className="font-mono-nums font-semibold">{formatBytes(totalLibraryBytes)}</span>
                  </div>
                  {storageEstimate.quotaBytes > 0 && (
                    <div className="flex justify-between gap-2">
                      <span className="text-[#6E7080] dark:text-[#A8AAB8] shrink-0">Quota Used</span>
                      <span className="font-mono-nums font-semibold truncate">
                        {formatBytes(storageEstimate.usageBytes)} /{' '}
                        {formatBytes(storageEstimate.quotaBytes)}
                      </span>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setRoute('file-manager')}
                  className="w-full min-h-[40px] rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold hover:border-[#22C55E]"
                >
                  Open File Manager
                </button>
              </div>
            </aside>
          </div>
        </>
      )}

      <ConfirmModal
        open={Boolean(confirmDeleteFolder)}
        title={confirmDeleteFolder ? `Delete "${confirmDeleteFolder.name}"?` : 'Delete folder'}
        description={
          confirmDeleteFolder && confirmDeleteFolder.count > 0
            ? `This removes "${confirmDeleteFolder.name}" and moves its ${confirmDeleteFolder.count} item(s) to Trash.`
            : `This removes the empty folder "${confirmDeleteFolder?.name || ''}".`
        }
        confirmLabel="Delete Folder"
        onConfirm={async () => {
          if (confirmDeleteFolder) {
            await deleteFolder(confirmDeleteFolder.id);
          }
          setConfirmDeleteFolder(null);
        }}
        onCancel={() => setConfirmDeleteFolder(null)}
      />
    </div>
  );
};
