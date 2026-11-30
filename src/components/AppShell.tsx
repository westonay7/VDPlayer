import React, { useEffect, useRef, useState } from 'react';
import {
  Clock,
  Crown,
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
  Menu,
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
import { AdBannerSlot } from './AdBannerSlot';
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
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [route]);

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

  const navigateAndClose = (target: AppRoute) => {
    setRoute(target);
    setDrawerOpen(false);
  };

  const renderSidebarNavContent = (onSelect: (r: AppRoute) => void) => (
    <>
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelect(item.id)}
              className={`w-full min-h-[44px] lg:min-h-[42px] px-3.5 py-2 rounded-xl flex items-center justify-between text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#5145E5] text-white'
                  : 'text-[#6E7080] dark:text-[#A8AAB8] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#191A23] dark:hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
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
          onClick={() => onSelect('account')}
          className={`w-full min-h-[44px] lg:min-h-[42px] px-3.5 py-2 rounded-xl flex items-center justify-between gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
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
          onClick={() => onSelect('premium')}
          className={`w-full min-h-[44px] lg:min-h-[42px] px-3.5 py-2 rounded-xl flex items-center justify-between gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
            route === 'premium'
              ? 'bg-[#5145E5] text-white'
              : 'text-[#6E7080] dark:text-[#A8AAB8] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#191A23] dark:hover:text-white'
          }`}
        >
          <span className="flex items-center gap-3 min-w-0">
            <Crown className="w-4 h-4 shrink-0" />
            <span className="truncate">Premium &amp; Pro</span>
          </span>
          {profile.plan === 'pro' && (
            <span className="text-[10px] font-semibold uppercase tracking-wide opacity-90">
              PRO
            </span>
          )}
        </button>
        <button
          onClick={() => onSelect('settings')}
          className={`w-full min-h-[44px] lg:min-h-[42px] px-3.5 py-2 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
            route === 'settings'
              ? 'bg-[#5145E5] text-white'
              : 'text-[#6E7080] dark:text-[#A8AAB8] hover:bg-black/5 dark:hover:bg-white/5'
          }`}
        >
          <Settings className="w-4 h-4 shrink-0" />
          <span>Settings</span>
        </button>
        <button
          onClick={() => onSelect('help')}
          className={`w-full min-h-[44px] lg:min-h-[42px] px-3.5 py-2 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
            route === 'help'
              ? 'bg-[#5145E5] text-white'
              : 'text-[#6E7080] dark:text-[#A8AAB8] hover:bg-black/5 dark:hover:bg-white/5'
          }`}
        >
          <HelpCircle className="w-4 h-4 shrink-0" />
          <span>Help &amp; Support</span>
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
    </>
  );

  return (
    <div className="min-h-dvh bg-[#F7F7FC] dark:bg-[#111218] text-[#191A23] dark:text-white flex">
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

      {/* Desktop Full Sidebar (lg+) */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 border-r border-black/8 dark:border-white/8 bg-white dark:bg-[#1B1D26] sticky top-0 h-dvh">
        <div className="h-16 px-5 flex items-center border-b border-black/6 dark:border-white/6">
          <button
            onClick={() => setRoute('home')}
            className="text-left focus-visible:outline-none"
          >
            <BrandLogo />
          </button>
        </div>

        {renderSidebarNavContent(setRoute)}
      </aside>

      {/* Tablet Compact Icon Rail (md to <lg) */}
      <aside
        aria-label="Tablet navigation rail"
        className="hidden md:flex lg:hidden flex-col w-[72px] shrink-0 border-r border-black/8 dark:border-white/8 bg-white dark:bg-[#1B1D26] sticky top-0 h-dvh items-center py-2.5"
      >
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open full navigation menu"
          title="Menu"
          className="w-11 h-11 rounded-xl flex items-center justify-center text-[#6E7080] dark:text-[#A8AAB8] hover:bg-black/5 dark:hover:bg-white/5 mb-2"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav className="flex-1 w-full overflow-y-auto no-scrollbar flex flex-col items-center gap-1 px-2 py-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setRoute(item.id)}
                title={item.label}
                aria-label={item.label}
                className={`relative w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                  active
                    ? 'bg-[#5145E5] text-white'
                    : 'text-[#6E7080] dark:text-[#A8AAB8] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#191A23] dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.id === 'trash' && trash.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-rose-500" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="w-full border-t border-black/6 dark:border-white/6 pt-2 flex flex-col items-center gap-1 px-2">
          <button
            onClick={() => setRoute('premium')}
            title="Premium & Pro"
            aria-label="Premium & Pro"
            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${
              route === 'premium'
                ? 'bg-[#5145E5] text-white'
                : 'text-[#6E7080] dark:text-[#A8AAB8] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            <Crown className="w-4 h-4" />
          </button>
          <button
            onClick={() => setRoute('settings')}
            title="Settings"
            aria-label="Settings"
            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${
              route === 'settings'
                ? 'bg-[#5145E5] text-white'
                : 'text-[#6E7080] dark:text-[#A8AAB8] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            onClick={() => setRoute('help')}
            title="Help & Support"
            aria-label="Help & Support"
            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${
              route === 'help'
                ? 'bg-[#5145E5] text-white'
                : 'text-[#6E7080] dark:text-[#A8AAB8] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Mobile & Tablet Slide-Over Navigation Drawer (<lg) */}
      {drawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-[min(82vw,18rem)] max-w-full h-dvh bg-white dark:bg-[#1B1D26] border-r border-black/10 dark:border-white/10 flex flex-col shadow-2xl">
            <div className="h-14 px-4 flex items-center justify-between border-b border-black/6 dark:border-white/6 shrink-0">
              <button
                onClick={() => navigateAndClose('home')}
                className="text-left focus-visible:outline-none"
              >
                <BrandLogo size={30} />
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="min-h-[44px] min-w-[44px] -mr-1.5 rounded-xl flex items-center justify-center text-[#6E7080] dark:text-[#A8AAB8] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarNavContent(navigateAndClose)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar (3-zone contract, <=48px on mobile) */}
        <header className="sticky top-0 z-30 h-12 sm:h-14 lg:h-16 px-3 sm:px-5 lg:px-8 bg-[#F7F7FC]/90 dark:bg-[#111218]/90 backdrop-blur-md border-b border-black/8 dark:border-white/8 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
          {/* Mobile Menu + Brand (<md) or Tablet Brand (<lg) */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 lg:hidden shrink-0 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden min-h-[40px] min-w-[40px] -ml-1 rounded-xl flex items-center justify-center text-[#191A23] dark:text-white hover:bg-black/5 dark:hover:bg-white/5"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setRoute('home')}
              className="text-left focus-visible:outline-none"
            >
              <BrandLogo size={28} showWordmark={true} />
            </button>
          </div>

          {/* Inline Search on Tablet & Desktop (md+) */}
          <div className="hidden md:flex items-center flex-1 max-w-xl relative min-w-0">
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
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {activeSession && playerDisplayMode === 'floating' && (
              <button
                onClick={() => setPlayerDisplayMode('fullscreen')}
                className="hidden sm:inline-flex min-h-[38px] px-3 py-1.5 rounded-xl bg-[#5145E5]/10 text-[#5145E5] dark:text-[#766AF2] text-xs font-semibold whitespace-nowrap"
              >
                Player
              </button>
            )}

            <button
              onClick={handleToggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 flex items-center justify-center hover:border-[#5145E5] transition-colors"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              onClick={() => setRoute('account')}
              aria-label={profile.signedIn ? `Account: ${profile.name}` : 'Sign in or create account'}
              className={`min-h-[38px] min-w-[38px] sm:min-h-[40px] px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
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
              className="min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {isScanning ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span className="sm:hidden">{isScanning ? '...' : 'Videos'}</span>
              <span className="hidden sm:inline">{isScanning ? 'Listing...' : 'Device Videos'}</span>
            </button>
          </div>
        </header>

        {/* Mobile inline search bar (<md only) */}
        <div className="md:hidden px-3.5 pt-2.5">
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
              className="w-full h-10 pl-10 pr-9 rounded-xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 text-sm outline-none focus:border-[#5145E5]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6E7080] hover:text-[#191A23] dark:hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <main className="flex-1 px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-8 max-w-7xl w-full mx-auto">
          {children}
          <AdBannerSlot />
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (5 tabs, compact height + iOS/Android safe-area) */}
      <nav
        aria-label="Primary mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 min-h-[52px] pb-[env(safe-area-inset-bottom)] bg-white/95 dark:bg-[#1B1D26]/95 backdrop-blur-md border-t border-black/10 dark:border-white/10 grid grid-cols-5 items-center"
      >
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = route === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setRoute(tab.id)}
              className={`min-h-[48px] py-1 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active
                  ? 'text-[#5145E5] dark:text-[#766AF2]'
                  : 'text-[#6E7080] dark:text-[#A8AAB8]'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
              <span className="truncate max-w-full px-1">{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
