import React, { useState } from 'react';
import {
  Bell,
  Captions,
  Cast,
  Crown,
  Download,
  HardDrive,
  Headphones,
  Info,
  LogIn,
  LogOut,
  Palette,
  Play,
  Shield,
  Sliders,
  Sparkles,
  User,
  UserCheck,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { AppRoute, AspectRatioMode, ThemeMode } from '../types/vdplayer';
import { formatBytes } from '../utils/formatters';
import { PWAInstallButton } from './PWAInstallButton';

const ACCENT_SWATCHES = [
  { label: 'Electric Indigo', hex: '#5145E5' },
  { label: 'Royal Violet', hex: '#7C3AED' },
  { label: 'Sky Blue', hex: '#0EA5E9' },
  { label: 'Emerald', hex: '#10B981' },
  { label: 'Crimson', hex: '#E11D48' },
  { label: 'Amber', hex: '#F59E0B' },
];

export const SettingsView: React.FC = () => {
  const {
    preferences,
    updatePreferences,
    profile,
    signOut,
    authBusy,
    folders,
    toggleFolderExcluded,
    videos,
    storageEstimate,
    clearAllHistory,
    clearStreamHistory,
    emptyTrash,
    setLaunchStage,
    setRoute,
    exportLibraryBackupJson,
    showToast,
  } = usePlayer();

  const [activeCategory, setActiveCategory] = useState<string>('general');
  const [showLicenses, setShowLicenses] = useState(false);

  const categories = [
    { id: 'general', label: 'General', icon: Sliders },
    { id: 'player', label: 'Player', icon: Play },
    { id: 'subtitles', label: 'Subtitles', icon: Captions },
    { id: 'audio', label: 'Audio & EQ', icon: Headphones },
    { id: 'appearance', label: 'Appearance', icon: Palette },
    { id: 'privacy', label: 'Privacy & Security', icon: Shield },
    { id: 'storage', label: 'Storage', icon: HardDrive },
    { id: 'casting', label: 'Casting', icon: Cast },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'account', label: 'Account & Pro', icon: User },
    { id: 'about', label: 'About', icon: Info },
  ];

  const handleDownloadBackup = () => {
    const json = exportLibraryBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vd-player-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Library metadata & playlists exported as JSON', 'success');
  };

  const handleNotificationToggle = async (checked: boolean) => {
    if (checked && typeof Notification !== 'undefined') {
      const res = await Notification.requestPermission();
      if (res !== 'granted') {
        showToast('Notification permission denied by browser', 'error');
        await updatePreferences({ notificationsEnabled: false });
        return;
      }
    }
    await updatePreferences({ notificationsEnabled: checked });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Settings</h1>
        <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mt-0.5">
          All preferences persist automatically in local storage.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-6 items-start">
        <div className="md:col-span-4 lg:col-span-3 flex md:flex-col gap-1.5 overflow-x-auto no-scrollbar pb-1 md:pb-0">
          {categories.map((c) => {
            const Icon = c.icon;
            const active = activeCategory === c.id;
            return (
              <button
                key={c.id}
                onClick={() => setActiveCategory(c.id)}
                className={`px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#5145E5] text-white'
                    : 'bg-white dark:bg-[#1B1D26] border border-black/6 dark:border-white/6 text-[#6E7080] dark:text-[#A8AAB8] hover:text-[#191A23] dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{c.label}</span>
              </button>
            );
          })}
        </div>

        <div className="md:col-span-8 lg:col-span-9 rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 p-4 sm:p-6 space-y-5">
          {activeCategory === 'general' && (
            <>
              <h2 className="font-display text-lg font-bold">General Preferences</h2>
              <div className="space-y-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
                  <div className="min-w-0">
                    <p className="font-medium">Application Language</p>
                    <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8]">Interface & menus</p>
                  </div>
                  <select
                    value={preferences.language}
                    onChange={(e) => updatePreferences({ language: e.target.value })}
                    className="h-9 px-3 rounded-lg bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-xs max-w-full"
                  >
                    <option value="English">English</option>
                    <option value="Español">Español</option>
                    <option value="Français">Français</option>
                    <option value="Deutsch">Deutsch</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
                  <div className="min-w-0">
                    <p className="font-medium">Default Home Screen</p>
                    <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8]">Initial screen on launch</p>
                  </div>
                  <select
                    value={preferences.defaultHomeRoute}
                    onChange={(e) => updatePreferences({ defaultHomeRoute: e.target.value as AppRoute })}
                    className="h-9 px-3 rounded-lg bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-xs max-w-full"
                  >
                    <option value="home">Home Dashboard (Video)</option>
                    <option value="music">Music</option>
                    <option value="all-videos">All Media</option>
                    <option value="folders">Folders</option>
                    <option value="playlists">Playlists</option>
                  </select>
                </div>

                <ToggleRow
                  label="Continue Watching Rail"
                  desc="Show partially watched videos on Home Dashboard"
                  checked={preferences.continueWatchingEnabled}
                  onChange={(v) => updatePreferences({ continueWatchingEnabled: v })}
                />
                <ToggleRow
                  label="Confirm Before Moving to Trash"
                  desc="Ask confirmation before deleting multiple files"
                  checked={preferences.confirmDelete}
                  onChange={(v) => updatePreferences({ confirmDelete: v })}
                />
                <div className="pt-2">
                  <button
                    onClick={() => setLaunchStage('welcome')}
                    className="px-4 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold"
                  >
                    Replay Welcome & Onboarding Flow
                  </button>
                </div>
              </div>
            </>
          )}

          {activeCategory === 'player' && (
            <>
              <h2 className="font-display text-lg font-bold">Playback Preferences</h2>
              <div className="space-y-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
                  <div className="min-w-0">
                    <p className="font-medium">Seek Interval</p>
                    <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8]">Double-tap & arrow skip seconds</p>
                  </div>
                  <select
                    value={preferences.seekIntervalSeconds}
                    onChange={(e) => updatePreferences({ seekIntervalSeconds: Number(e.target.value) })}
                    className="h-9 px-3 rounded-lg bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-xs font-mono-nums max-w-full"
                  >
                    <option value={5}>5 sec</option>
                    <option value={10}>10 sec</option>
                    <option value={15}>15 sec</option>
                    <option value={30}>30 sec</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
                  <div className="min-w-0">
                    <p className="font-medium">Default Aspect Ratio</p>
                  </div>
                  <select
                    value={preferences.defaultAspectRatio}
                    onChange={(e) =>
                      updatePreferences({ defaultAspectRatio: e.target.value as AspectRatioMode })
                    }
                    className="h-9 px-3 rounded-lg bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-xs max-w-full"
                  >
                    <option value="fit">Fit to Screen</option>
                    <option value="fill">Fill / Crop</option>
                    <option value="stretch">Stretch</option>
                    <option value="16:9">16:9</option>
                    <option value="21:9">21:9</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
                  <div className="min-w-0">
                    <p className="font-medium">Auto-Hide Player Controls</p>
                    <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8]">
                      Seconds before HUD fades during playback
                    </p>
                  </div>
                  <select
                    value={preferences.autoHideControlsSeconds}
                    onChange={(e) =>
                      updatePreferences({ autoHideControlsSeconds: Number(e.target.value) })
                    }
                    className="h-9 px-3 rounded-lg bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-xs font-mono-nums max-w-full"
                  >
                    <option value={2}>2 sec</option>
                    <option value={4}>4 sec</option>
                    <option value={6}>6 sec</option>
                    <option value={10}>10 sec</option>
                  </select>
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="font-medium">Gesture Sensitivity</span>
                    <span className="font-mono-nums text-xs">{preferences.gestureSensitivity}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={1.5}
                    step={0.1}
                    value={preferences.gestureSensitivity}
                    onChange={(e) => updatePreferences({ gestureSensitivity: Number(e.target.value) })}
                    className="w-full accent-[#5145E5]"
                  />
                </div>

                <ToggleRow
                  label="Auto-Play Next Video"
                  desc="Automatically play next item in queue or folder"
                  checked={preferences.autoPlayNext}
                  onChange={(v) => updatePreferences({ autoPlayNext: v })}
                />
                <ToggleRow
                  label="Remember Playback Position"
                  desc="Resume videos from where you left off"
                  checked={preferences.rememberPosition}
                  onChange={(v) => updatePreferences({ rememberPosition: v })}
                />
                <ToggleRow
                  label="Remember Playback Speed"
                  desc="Keep selected speed across videos"
                  checked={preferences.rememberPlaybackSpeed}
                  onChange={(v) => updatePreferences({ rememberPlaybackSpeed: v })}
                />
                <ToggleRow
                  label="Background Playback & Lock-Screen Controls"
                  desc="Keep audio active when switching tabs or locking screen with OS media notification controls"
                  checked={preferences.backgroundPlaybackEnabled}
                  onChange={(v) => updatePreferences({ backgroundPlaybackEnabled: v })}
                />
              </div>
            </>
          )}

          {activeCategory === 'subtitles' && (
            <>
              <h2 className="font-display text-lg font-bold">Default Subtitle Styling</h2>
              <div className="space-y-4 text-sm">
                <ToggleRow
                  label="Enable Subtitles Automatically"
                  desc="Load matching SRT/VTT tracks when available"
                  checked={preferences.subtitleStyle.enabled}
                  onChange={(v) =>
                    updatePreferences({
                      subtitleStyle: { ...preferences.subtitleStyle, enabled: v },
                    })
                  }
                />
                <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
                  <span className="font-medium">Preferred Subtitle Language</span>
                  <select
                    value={preferences.subtitleStyle.preferredLanguage}
                    onChange={(e) =>
                      updatePreferences({
                        subtitleStyle: { ...preferences.subtitleStyle, preferredLanguage: e.target.value },
                      })
                    }
                    className="h-9 px-3 rounded-lg bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-xs max-w-full"
                  >
                    <option value="en">English (en)</option>
                    <option value="es">Spanish (es)</option>
                    <option value="fr">French (fr)</option>
                    <option value="de">German (de)</option>
                  </select>
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="font-medium">Default Font Size</span>
                    <span className="font-mono-nums text-xs">{preferences.subtitleStyle.fontSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={14}
                    max={34}
                    value={preferences.subtitleStyle.fontSize}
                    onChange={(e) =>
                      updatePreferences({
                        subtitleStyle: { ...preferences.subtitleStyle, fontSize: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-[#5145E5]"
                  />
                </div>
              </div>
            </>
          )}

          {activeCategory === 'audio' && (
            <>
              <h2 className="font-display text-lg font-bold">Audio & Equalizer Defaults</h2>
              <div className="space-y-4 text-sm">
                <ToggleRow
                  label="Enable 5-Band Web Audio Equalizer"
                  desc="Apply acoustic filters during playback"
                  checked={preferences.equalizer.enabled}
                  onChange={(v) =>
                    updatePreferences({
                      equalizer: { ...preferences.equalizer, enabled: v },
                    })
                  }
                />
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="font-medium">Default Volume Boost</span>
                    <span className="font-mono-nums text-xs">
                      {Math.round(preferences.equalizer.volumeBoost * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={2}
                    step={0.05}
                    value={preferences.equalizer.volumeBoost}
                    onChange={(e) =>
                      updatePreferences({
                        equalizer: { ...preferences.equalizer, volumeBoost: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-[#5145E5]"
                  />
                </div>
              </div>
            </>
          )}

          {activeCategory === 'appearance' && (
            <>
              <h2 className="font-display text-lg font-bold">Theme & Layout</h2>
              <div className="space-y-5 text-sm">
                <div>
                  <p className="font-medium mb-2">Theme Mode</p>
                  <div className="grid grid-cols-3 gap-2">
                    {(['dark', 'light', 'system'] as ThemeMode[]).map((mode) => (
                      <button
                        key={mode}
                        onClick={() => updatePreferences({ theme: mode })}
                        className={`py-2.5 rounded-xl border text-xs font-semibold capitalize ${
                          preferences.theme === mode
                            ? 'bg-[#5145E5] text-white border-[#5145E5]'
                            : 'border-black/10 dark:border-white/10'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="font-medium mb-2">Accent Color</p>
                  <div className="flex flex-wrap gap-2">
                    {ACCENT_SWATCHES.map((sw) => {
                      const active = preferences.accentColor.toLowerCase() === sw.hex.toLowerCase();
                      return (
                        <button
                          key={sw.hex}
                          type="button"
                          onClick={() => updatePreferences({ accentColor: sw.hex })}
                          className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 ${
                            active
                              ? 'border-[#191A23] dark:border-white bg-black/5 dark:bg-white/5'
                              : 'border-black/10 dark:border-white/10'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full shrink-0"
                            style={{ backgroundColor: sw.hex }}
                          />
                          <span>{sw.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="font-medium mb-2">Default Library Layout</p>
                  <div className="grid grid-cols-2 gap-2 max-w-xs">
                    {(['grid', 'list'] as const).map((m) => (
                      <button
                        key={m}
                        onClick={() => updatePreferences({ layoutMode: m })}
                        className={`py-2 rounded-xl border text-xs font-semibold capitalize ${
                          preferences.layoutMode === m
                            ? 'bg-[#5145E5] text-white border-[#5145E5]'
                            : 'border-black/10 dark:border-white/10'
                        }`}
                      >
                        {m} View
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {activeCategory === 'privacy' && (
            <>
              <h2 className="font-display text-lg font-bold">Privacy & Security Controls</h2>
              <div className="space-y-4 text-sm">
                <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] leading-relaxed">
                  Private Folder media is encrypted locally using AES-GCM 256-bit keys and PBKDF2
                  salted PIN verification. Control local watch tracking, resume storage, and ad
                  personalization below.
                </p>

                <ToggleRow
                  label="Show Continue Watching History Rail"
                  desc="Display partially watched videos on the Home Dashboard"
                  checked={preferences.continueWatchingEnabled}
                  onChange={(v) => updatePreferences({ continueWatchingEnabled: v })}
                />

                <ToggleRow
                  label="Remember Resume Positions"
                  desc="Save video playback timestamps locally in IndexedDB"
                  checked={preferences.rememberPosition}
                  onChange={(v) => updatePreferences({ rememberPosition: v })}
                />

                <ToggleRow
                  label="Allow Personalized Ads (Free Tier)"
                  desc="When off, any configured AdMob/AdSense unit serves strictly non-personalized ads (NPA)"
                  checked={preferences.personalizedAdsConsent}
                  onChange={(v) => updatePreferences({ personalizedAdsConsent: v })}
                />

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    onClick={() => setRoute('private')}
                    className="px-4 py-2 rounded-xl bg-[#5145E5] text-white text-xs font-semibold"
                  >
                    Open Private Folder Settings
                  </button>
                  <button
                    onClick={clearAllHistory}
                    className="px-4 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold"
                  >
                    Clear Playback History
                  </button>
                  <button
                    onClick={clearStreamHistory}
                    className="px-4 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold"
                  >
                    Clear Stream History
                  </button>
                </div>
              </div>
            </>
          )}

          {activeCategory === 'storage' && (
            <>
              <h2 className="font-display text-lg font-bold">Storage & Scan Folders</h2>
              <div className="space-y-4 text-sm">
                <div className="p-3.5 sm:p-4 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] flex flex-wrap items-center justify-between gap-2">
                  <span>Indexed Library Size ({videos.length} files)</span>
                  <span className="font-mono-nums font-bold">
                    {formatBytes(videos.reduce((a, v) => a + v.sizeBytes, 0))}
                  </span>
                </div>
                {storageEstimate.quotaBytes > 0 && (
                  <div className="p-3.5 sm:p-4 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] flex flex-wrap items-center justify-between gap-2">
                    <span>Browser IndexedDB Usage</span>
                    <span className="font-mono-nums font-bold">
                      {formatBytes(storageEstimate.usageBytes)} / {formatBytes(storageEstimate.quotaBytes)}
                    </span>
                  </div>
                )}

                <ToggleRow
                  label="Auto-Scan Device Folders on Launch"
                  desc="Automatically request read access and refresh linked device folders when VD Player starts"
                  checked={preferences.autoScanOnLaunch}
                  onChange={(v) => updatePreferences({ autoScanOnLaunch: v })}
                />

                <div>
                  <p className="font-semibold mb-2">Folder Scan Exclusions</p>
                  <div className="space-y-2">
                    {folders.map((fl) => (
                      <div
                        key={fl.id}
                        className="px-3.5 py-2.5 rounded-xl border border-black/8 dark:border-white/8 flex items-center justify-between gap-3"
                      >
                        <span className="text-xs font-medium truncate">{fl.name}</span>
                        <button
                          onClick={() => toggleFolderExcluded(fl.id)}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                            fl.isExcluded
                              ? 'bg-amber-500/15 text-amber-500'
                              : 'bg-black/5 dark:bg-white/5'
                          }`}
                        >
                          {fl.isExcluded ? 'Excluded' : 'Included'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    onClick={() => emptyTrash()}
                    className="px-4 py-2 rounded-xl border border-rose-500/30 text-rose-500 text-xs font-semibold"
                  >
                    Empty Trash Now
                  </button>
                </div>
              </div>
            </>
          )}

          {activeCategory === 'casting' && (
            <>
              <h2 className="font-display text-lg font-bold">Google Cast & TV Casting</h2>
              <div className="space-y-4 text-sm">
                <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] leading-relaxed">
                  VD Player integrates the Google Cast Web Sender SDK (with W3C Remote Playback
                  fallback) to discover real Chromecast, Google TV, and AirPlay receivers on your
                  local network and control playback directly from the player.
                </p>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Cast Receiver Application ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={preferences.castReceiverAppId || ''}
                    onChange={(e) => updatePreferences({ castReceiverAppId: e.target.value })}
                    placeholder="CC1AD845 (Default Media Receiver)"
                    className="w-full max-w-sm h-10 px-3.5 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-xs font-mono-nums outline-none focus:border-[#5145E5]"
                  />
                  <p className="text-[11px] text-[#6E7080] dark:text-[#A8AAB8] mt-1.5 leading-relaxed">
                    Leave blank to use the official Google Default Media Receiver (
                    <code>CC1AD845</code>), or enter your registered custom Receiver ID from the
                    Google Cast SDK Developer Console.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/8 dark:border-white/8 text-xs text-[#6E7080] dark:text-[#A8AAB8] space-y-1.5">
                  <p className="font-semibold text-[#111218] dark:text-white">
                    Receiver & Stream Requirements
                  </p>
                  <p>
                    • External Chromecast hardware fetches HTTP/HTTPS, HLS (.m3u8), and MPEG-DASH
                    (.mpd) URLs directly — remote servers must send CORS headers.
                  </p>
                  <p>
                    • Local browser Blob/FileSystem files cannot be served directly to Chromecast
                    hardware without a LAN HTTP media server; use Chrome Tab Cast for local files.
                  </p>
                </div>
              </div>
            </>
          )}

          {activeCategory === 'notifications' && (
            <>
              <h2 className="font-display text-lg font-bold">Notifications</h2>
              <ToggleRow
                label="Enable Browser Alerts"
                desc="Notify when sleep timers end or library scans complete"
                checked={preferences.notificationsEnabled}
                onChange={handleNotificationToggle}
              />
            </>
          )}

          {activeCategory === 'account' && (
            <>
              <h2 className="font-display text-lg font-bold">Account, Sync & Pro Architecture</h2>
              <div className="space-y-5 text-sm">
                <div className="p-4 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/8 dark:border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-sm truncate">
                        {profile.signedIn ? profile.name : 'Guest Mode (Not Signed In)'}
                      </p>
                      {profile.signedIn && (
                        <span className="text-xs font-semibold text-emerald-500 inline-flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5" /> Signed In
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mt-1">
                      {profile.signedIn
                        ? profile.email
                        : 'Create an optional account or sign in to sync playlists, favorites, and player preferences.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {profile.signedIn ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setRoute('account')}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-xs font-semibold"
                        >
                          Manage Account & Sync
                        </button>
                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={signOut}
                          className="min-h-[40px] px-4 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <LogOut className="w-3.5 h-3.5" /> Sign Out
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setRoute('account')}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <LogIn className="w-3.5 h-3.5" /> Sign In / Create Account
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    className="min-h-[40px] px-4 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Export Playlists & Settings JSON
                  </button>
                </div>

                <div className="p-4 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/8 dark:border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#5145E5]" />
                      <p className="font-semibold text-sm">
                        {profile.plan === 'pro' ? 'VD Player Pro Active' : 'VD Player Free Edition'}
                      </p>
                    </div>
                    <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] leading-relaxed">
                      All local playback, 5-band EQ, subtitle sync, and AES-GCM Private Vault
                      encryption are included free. Upgrade via Google Play Billing inside Android
                      TWA builds to go ad-free and manage subscriptions.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRoute('premium')}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    {profile.plan === 'pro' ? 'Manage Pro Plan' : 'Upgrade to Pro'}
                  </button>
                </div>
              </div>
            </>
          )}

          {activeCategory === 'about' && (
            <>
              <h2 className="font-display text-lg font-bold">About VD Player</h2>
              <div className="space-y-3 text-sm">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 py-2 border-b border-black/6 dark:border-white/6">
                  <span className="text-[#6E7080] dark:text-[#A8AAB8]">Application Name</span>
                  <span className="font-semibold">VD Player — Premium Video Player</span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 py-2 border-b border-black/6 dark:border-white/6">
                  <span className="text-[#6E7080] dark:text-[#A8AAB8]">Version</span>
                  <span className="font-mono-nums">1.0.0 (Web & PWA)</span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 py-2 border-b border-black/6 dark:border-white/6">
                  <span className="text-[#6E7080] dark:text-[#A8AAB8] shrink-0">Playback Engine</span>
                  <span className="sm:text-right">HTML5 Media + hls.js + dash.js + Google Cast + Web Audio</span>
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  <PWAInstallButton />
                  <button
                    onClick={() => setShowLicenses((s) => !s)}
                    className="px-4 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold"
                  >
                    {showLicenses ? 'Hide Open-Source Licenses' : 'View Open-Source Licenses'}
                  </button>
                  <button
                    onClick={() => setRoute('help')}
                    className="px-4 py-2 rounded-xl bg-[#5145E5] text-white text-xs font-semibold"
                  >
                    Open Help & Support
                  </button>
                </div>
                {showLicenses && (
                  <div className="p-4 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] text-xs font-mono-nums space-y-1 text-[#6E7080] dark:text-[#A8AAB8]">
                    <p>React 19 — MIT License</p>
                    <p>hls.js — Apache-2.0 License</p>
                    <p>Lucide Icons — ISC License</p>
                    <p>Tailwind CSS — MIT License</p>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

const ToggleRow: React.FC<{
  label: string;
  desc: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}> = ({ label, desc, checked, onChange }) => (
  <label className="flex items-center justify-between gap-4 cursor-pointer">
    <div>
      <p className="font-medium">{label}</p>
      <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8]">{desc}</p>
    </div>
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="w-4 h-4 accent-[#5145E5] shrink-0"
    />
  </label>
);
