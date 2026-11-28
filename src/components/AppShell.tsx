import React, { useRef } from 'react';
import {
  Clock,
  Film,
  Folder,
  FolderCog,
  Globe,
  Heart,
  HelpCircle,
  Home,
  ListVideo,
  Lock,
  LogIn,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { AppRoute } from '../types/vdplayer';
import { BrandLogo } from './BrandLogo';
import { formatBytes } from '../utils/formatters';
import { supportsWebkitDirectoryFallback } from '../utils/deviceLibrary';

const NAV_ITEMS: Array<{ id: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'all-videos', label: 'All Videos', icon: Film },
  { id: 'folders', label: 'Folders', icon: Folder },
  { id: 'playlists', label: 'Playlists', icon: ListVideo },
  { id: 'favorites', label: 'Favorites', icon: Heart },
  { id: 'private', label: 'Private Folder', icon: Lock },
  { id: 'streaming', label: 'Online Stream', icon: Globe },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'file-manager', label: 'File Manager', icon: FolderCog },
  { id: 'trash', label: 'Trash', icon: Trash2 },
];

const MOBILE_TABS: Array<{ id: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'folders', label: 'Folders', icon: Folder },
  { id: 'playlists', label: 'Playlists', icon: ListVideo },
  { id: 'private', label: 'Private', icon: Lock },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    route,
    setRoute,
    searchQuery,
    setSearchQuery,
    preferences,
    updatePreferences,
    importFiles,
    connectDeviceFolder,
    isScanning,
    videos,
    trash,
    storageEstimate,
    activeSession,
    playerDisplayMode,
    setPlayerDisplayMode,
    profile,
  } = usePlayer();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const handleDeviceVideosClick = async () => {
    const res = await connectDeviceFolder();
    if (res.fallbackNeeded) {
      if (supportsWebkitDirectoryFallback()) {
        folderInputRef.current?.click();
      } else {
        fileInputRef.current?.click();
      }
    }
  };

  const totalLibraryBytes = videos.reduce((acc, v) => acc + (v.sizeBytes || 0), 0);
  const isDark =
    preferences.theme === 'dark' ||
    (preferences.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const handleToggleTheme = () => {
    updatePreferences({ theme: isDark ? 'light' : 'dark' });
  };

  return (
    <div className="min-h-screen bg-[#F7F7FC] dark:bg-[#111218] text-[#191A23] dark:text-white flex">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="video/*,.mkv,.avi,.mov,.flv,.wmv,.webm,.m4v,.3gp,.ts,.mpeg,.mpg"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            importFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            importFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 border-r border-black/8 dark:border-white/8 bg-white dark:bg-[#1B1D26] sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center border-b border-black/6 dark:border-white/6">
          <button
            onClick={() => setRoute('home')}
            className="text-left focus-visible:outline-none"
          >
            <BrandLogo />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setRoute(item.id)}
                className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl flex items-center justify-between text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#5145E5] text-white'
                    : 'text-[#6E7080] dark:text-[#A8AAB8] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#191A23] dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'trash' && trash.length > 0 && (
                  <span className="font-mono-nums text-xs opacity-80">{trash.length}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-black/6 dark:border-white/6 space-y-1">
          <button
            onClick={() => setRoute('account')}
            className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl flex items-center justify-between gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
              route === 'account'
                ? 'bg-[#5145E5] text-white'
                : 'text-[#6E7080] dark:text-[#A8AAB8] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#191A23] dark:hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              {profile.signedIn ? (
                <User className="w-4 h-4 shrink-0" />
              ) : (
                <LogIn className="w-4 h-4 shrink-0" />
              )}
              <span className="truncate">{profile.signedIn ? profile.name : 'Sign In / Account'}</span>
            </span>
          </button>
          <button
            onClick={() => setRoute('settings')}
            className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors ${
              route === 'settings'
                ? 'bg-[#5145E5] text-white'
                : 'text-[#6E7080] dark:text-[#A8AAB8] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Settings</span>
          </button>
          <button
            onClick={() => setRoute('help')}
            className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors ${
              route === 'help'
                ? 'bg-[#5145E5] text-white'
                : 'text-[#6E7080] dark:text-[#A8AAB8] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            <HelpCircle className="w-4 h-4" />
            <span>Help & Support</span>
          </button>

          <div className="pt-3 px-2">
            <div className="flex items-center justify-between text-xs text-[#6E7080] dark:text-[#A8AAB8]">
              <span>Library Size</span>
              <span className="font-mono-nums">{formatBytes(totalLibraryBytes)}</span>
            </div>
            {storageEstimate.quotaBytes > 0 && (
              <div className="mt-1.5 h-1.5 rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#5145E5]"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(4, Math.round((storageEstimate.usageBytes / storageEstimate.quotaBytes) * 100))
                    )}%`,
                  }}
                />
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar (3-zone contract) */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 px-4 lg:px-8 bg-[#F7F7FC]/90 dark:bg-[#111218]/90 backdrop-blur-md border-b border-black/8 dark:border-white/8 flex items-center justify-between gap-4 lg:gap-8">
          {/* Mobile Brand / Desktop Search */}
          <div className="flex items-center gap-3 lg:hidden shrink-0">
            <BrandLogo size={30} showWordmark={true} />
          </div>

          <div className="hidden lg:flex items-center flex-1 max-w-xl relative">
            <Search className="w-4 h-4 text-[#6E7080] dark:text-[#A8AAB8] absolute left-3.5 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (e.target.value.trim() && route !== 'all-videos') {
                  setRoute('all-videos');
                }
              }}
              placeholder="Search videos, folders, resolutions, formats..."
              className="w-full h-10 pl-10 pr-9 rounded-xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 text-sm focus:border-[#5145E5] outline-none"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 text-[#6E7080] hover:text-[#191A23] dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Right Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {activeSession && playerDisplayMode === 'floating' && (
              <button
                onClick={() => setPlayerDisplayMode('fullscreen')}
                className="hidden sm:inline-flex min-h-[38px] px-3 py-1.5 rounded-xl bg-[#5145E5]/10 text-[#5145E5] dark:text-[#766AF2] text-xs font-semibold whitespace-nowrap"
              >
                Return to Player
              </button>
            )}

            <button
              onClick={handleToggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 flex items-center justify-center hover:border-[#5145E5] transition-colors"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              onClick={() => setRoute('account')}
              aria-label={profile.signedIn ? `Account: ${profile.name}` : 'Sign in or create account'}
              className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                route === 'account'
                  ? 'bg-[#5145E5]/10 border-[#5145E5] text-[#5145E5] dark:text-[#766AF2]'
                  : 'bg-white dark:bg-[#1B1D26] border-black/10 dark:border-white/10 hover:border-[#5145E5]'
              }`}
            >
              {profile.signedIn ? (
                <>
                  <span className="w-5 h-5 rounded-md bg-[#5145E5] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                    {profile.name
                      .split(' ')
                      .map((p) => p[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase() || 'VD'}
                  </span>
                  <span className="hidden sm:inline max-w-[110px] truncate">{profile.name}</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">Sign In</span>
                </>
              )}
            </button>

            <button
              onClick={handleDeviceVideosClick}
              disabled={isScanning}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {isScanning ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>{isScanning ? 'Listing...' : 'Device Videos'}</span>
            </button>
          </div>
        </header>

        {/* Mobile inline search bar */}
        <div className="lg:hidden px-4 pt-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6E7080] dark:text-[#A8AAB8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (e.target.value.trim() && route !== 'all-videos') {
                  setRoute('all-videos');
                }
              }}
              placeholder="Search videos or folders..."
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 text-sm outline-none"
            />
          </div>
        </div>

        <main className="flex-1 px-4 lg:px-8 py-6 pb-24 lg:pb-10 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (5 tabs, compact height) */}
      <nav
        aria-label="Primary mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-white/95 dark:bg-[#1B1D26]/95 backdrop-blur-md border-t border-black/10 dark:border-white/10 grid grid-cols-5 items-center"
      >
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = route === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setRoute(tab.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active
                  ? 'text-[#5145E5] dark:text-[#766AF2]'
                  : 'text-[#6E7080] dark:text-[#A8AAB8]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
