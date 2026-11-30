import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FolderOpen,
  HardDrive,
  Bell,
  Shield,
  Sliders,
  Sparkles,
  Upload,
  AlertCircle,
  LogIn,
  RefreshCw,
  Settings,
  UserCheck,
  Wifi,
  X,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { BrandLogo } from './BrandLogo';
import { AuthAccountView } from './AuthAccountView';
import { supportsWebkitDirectoryFallback } from '../utils/deviceLibrary';

const SLIDES = [
  {
    title: 'All Your Videos in One Place.',
    points: [
      'Discover and import videos stored on your device or folders.',
      'Organize clips automatically by folder with rich thumbnails.',
      'Inspect resolution, duration, file size, and playback history.',
    ],
    image: '/src/assets/images/welcome_cinema_hero_1795891224208.jpg',
    icon: FolderOpen,
  },
  {
    title: 'Powerful Video Playback.',
    points: [
      'Smooth hardware-accelerated playback across MP4, WEBM, MKV, MOV & HLS.',
      '0.25x to 4.0x speed, A-B repeat, frame stepping, and video bookmarks.',
      'Intuitive touch gestures for seeking, brightness, and volume.',
    ],
    image: '/src/assets/images/welcome_cinema_hero_1795891224208.jpg',
    icon: Sparkles,
  },
  {
    title: 'Privacy and Security.',
    points: [
      'Protect personal clips inside an AES-GCM 256-bit encrypted Private Folder.',
      'Salted PBKDF2 PIN protection and optional biometric passkey unlock.',
      'Private videos stay encrypted at rest and never appear in public lists.',
    ],
    image: '/src/assets/images/onboarding_privacy_vault_1795891224954.jpg',
    icon: Shield,
  },
  {
    title: 'Customize Your Experience.',
    points: [
      'Load SRT, VTT, ASS/SSA subtitles with live sync offset and styling.',
      'Shape sound in real time with a 5-band Web Audio Equalizer & 10 presets.',
      'Picture-in-Picture, draggable Floating Player, Dark & Light themes.',
    ],
    image: '/src/assets/images/onboarding_audio_studio_1795891225049.jpg',
    icon: Sliders,
  },
];

export const OnboardingFlow: React.FC = () => {
  const {
    launchStage,
    setLaunchStage,
    completeOnboarding,
    importFiles,
    connectDeviceFolder,
    importStarterSamples,
    isScanning,
    scanStatus,
    videos,
    updatePreferences,
    profile,
    pendingVerificationEmail,
    gmailAuthorizedNotice,
    showToast,
  } = usePlayer();

  const [slideIndex, setSlideIndex] = useState(0);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showPermissionHelp, setShowPermissionHelp] = useState(false);
  const [notifStatus, setNotifStatus] = useState<'granted' | 'denied' | 'default'>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );
  const [persistStatus, setPersistStatus] = useState<'granted' | 'prompt' | 'unavailable'>('prompt');
  const [mediaAccessStatus, setMediaAccessStatus] = useState<'prompt' | 'granted' | 'denied'>('prompt');
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [scanFinished, setScanFinished] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    if ((pendingVerificationEmail || gmailAuthorizedNotice) && launchStage === 'welcome') {
      setShowAuthModal(true);
    }
  }, [pendingVerificationEmail, gmailAuthorizedNotice, launchStage]);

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

  useEffect(() => {
    if (navigator.storage && navigator.storage.persisted) {
      navigator.storage
        .persisted()
        .then((p) => setPersistStatus(p ? 'granted' : 'prompt'))
        .catch(() => setPersistStatus('unavailable'));
    } else {
      setPersistStatus('unavailable');
    }
  }, []);

  const handleRequestNotifications = async () => {
    if (typeof Notification === 'undefined') {
      showToast('Browser notifications are unavailable here', 'info');
      return;
    }
    try {
      const res = await Notification.requestPermission();
      setNotifStatus(res);
      await updatePreferences({ notificationsEnabled: res === 'granted' });
    } catch {
      showToast('Notification permission request blocked', 'error');
    }
  };

  const handleRequestPersistStorage = async () => {
    if (navigator.storage && navigator.storage.persist) {
      const granted = await navigator.storage.persist();
      setPersistStatus(granted ? 'granted' : 'prompt');
      showToast(
        granted ? 'Persistent offline storage enabled' : 'Browser will manage storage automatically',
        'info'
      );
    }
  };

  const handleScanLocalAndSamples = async (includeSamples: boolean) => {
    cancelledRef.current = false;
    setScanFinished(false);
    setLaunchStage('scanning');
    if (includeSamples) {
      await importStarterSamples();
    }
    if (!cancelledRef.current) {
      setScanFinished(true);
      window.setTimeout(() => {
        if (!cancelledRef.current) {
          completeOnboarding();
        }
      }, 950);
    }
  };

  const handleConnectDeviceAccess = async () => {
    const res = await connectDeviceFolder();
    if (res.ok) {
      setMediaAccessStatus('granted');
      setLaunchStage('scanning');
      setScanFinished(true);
      if ((res.count || 0) > 0) {
        window.setTimeout(() => {
          if (!cancelledRef.current) completeOnboarding();
        }, 900);
      }
      return;
    }
    if (res.cancelled) {
      setMediaAccessStatus('denied');
      return;
    }
    if (res.fallbackNeeded) {
      if (supportsWebkitDirectoryFallback()) {
        folderInputRef.current?.click();
      } else {
        fileInputRef.current?.click();
      }
      return;
    }
    setMediaAccessStatus('denied');
  };

  const handleLocalImportChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    cancelledRef.current = false;
    setMediaAccessStatus('granted');
    setScanFinished(false);
    setLaunchStage('scanning');
    const imported = await importFiles(files);
    setScanFinished(true);
    if (imported.length > 0 && !cancelledRef.current) {
      window.setTimeout(() => {
        if (!cancelledRef.current) completeOnboarding();
      }, 900);
    }
  };

  if (launchStage === 'splash') {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#111218] text-white px-6 overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(81,69,229,0.28)_0%,rgba(17,18,24,0)_62%)] pointer-events-none"
        />
        <div className="relative flex flex-col items-center text-center">
          <div className="mb-5 animate-[pulse_2s_ease-in-out_infinite]">
            <BrandLogo size={68} showWordmark={false} />
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">VD Player</h1>
          <p className="text-sm text-[#A8AAB8] mt-1.5">Premium Video Player</p>
          <div className="w-44 h-1 bg-[#1B1D26] rounded-full overflow-hidden mt-8">
            <div className="h-full bg-gradient-to-r from-[#5145E5] to-[#766AF2] rounded-full w-2/3 transition-all duration-700" />
          </div>
        </div>
      </div>
    );
  }

  if (launchStage === 'welcome') {
    return (
      <div className="min-h-dvh bg-[#F7F7FC] dark:bg-[#111218] text-[#191A23] dark:text-white flex flex-col justify-between p-4 sm:p-6 lg:p-12">
        <header className="max-w-6xl w-full mx-auto flex items-center justify-between gap-2 sm:gap-4">
          <BrandLogo subtitle="Premium Video Player" />
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            <button
              onClick={() => setShowPrivacyModal(true)}
              className="px-2 py-1 text-xs sm:text-sm font-medium text-[#6E7080] dark:text-[#A8AAB8] hover:text-[#5145E5] dark:hover:text-[#766AF2] transition-colors whitespace-nowrap"
            >
              Privacy Policy
            </button>
            <button
              onClick={() => setShowAuthModal(true)}
              className="min-h-[40px] px-3 sm:px-4 py-2 rounded-xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 hover:border-[#5145E5] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap transition-colors max-w-[140px] sm:max-w-none"
            >
              {profile.signedIn ? (
                <>
                  <UserCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span className="truncate">{profile.name}</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4 text-[#5145E5] dark:text-[#766AF2] shrink-0" />
                  <span>Sign In</span>
                </>
              )}
            </button>
          </div>
        </header>

        <main className="max-w-6xl w-full mx-auto my-5 sm:my-8 grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-12 items-stretch">
          <div className="md:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold tracking-wider text-[#5145E5] dark:text-[#766AF2] mb-2.5 sm:mb-3">
              LOCAL MEDIA · STREAMING · PRIVATE VAULT
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-tight text-balance">
              Your Videos. Your Experience.
            </h1>
            <p className="mt-3 sm:mt-4 text-sm sm:text-base text-[#6E7080] dark:text-[#A8AAB8] leading-relaxed max-w-xl">
              VD Player delivers cinema-grade local and network video playback with a real-time
              5-band Web Audio Equalizer, synchronized subtitles, Picture-in-Picture, and an
              AES-GCM encrypted Private Folder.
            </p>

            <div className="mt-6 sm:mt-8 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3.5">
              <button
                onClick={() => setLaunchStage('onboarding')}
                className="min-h-[46px] sm:min-h-[48px] px-6 sm:px-7 py-3 rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white font-semibold text-sm transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                Get Started
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => handleScanLocalAndSamples(true)}
                className="min-h-[46px] sm:min-h-[48px] px-5 sm:px-6 py-3 rounded-xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 hover:border-[#5145E5] text-sm font-semibold transition-colors whitespace-nowrap text-center"
              >
                Quick Start with Sample Library
              </button>
              {!profile.signedIn && (
                <button
                  onClick={() => setShowAuthModal(true)}
                  className="min-h-[46px] sm:min-h-[48px] px-5 py-3 rounded-xl border border-black/10 dark:border-white/10 hover:border-[#5145E5] text-sm font-medium text-[#191A23] dark:text-white inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
                >
                  <LogIn className="w-4 h-4 text-[#5145E5] dark:text-[#766AF2]" />
                  Sign In / Create Account
                </button>
              )}
            </div>
          </div>

          <div className="md:col-span-6">
            <div className="relative h-48 sm:h-72 md:h-full min-h-[200px] sm:min-h-[300px] rounded-2xl overflow-hidden bg-[#1B1D26] border border-black/10 dark:border-white/10">
              <img
                src="/src/assets/images/welcome_cinema_hero_1795891224208.jpg"
                alt="VD Player minimalist architectural screening studio"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#111218]/90 via-[#111218]/20 to-transparent" />
              <div className="absolute bottom-4 sm:bottom-5 left-4 sm:left-5 right-4 sm:right-5 text-white">
                <p className="text-xs text-[#A8AAB8]">Engineered for privacy & control</p>
                <p className="font-display text-base sm:text-lg font-semibold mt-0.5">
                  Offline-first playback with zero tracking
                </p>
              </div>
            </div>
          </div>
        </main>

        <footer className="max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-2 sm:gap-4 text-xs text-[#6E7080] dark:text-[#A8AAB8]">
          <span>VD Player · Web & Progressive Media Edition</span>
          <button
            onClick={() => completeOnboarding()}
            className="hover:underline text-[#191A23] dark:text-white font-medium"
          >
            Skip setup and enter empty dashboard
          </button>
        </footer>

        {showPrivacyModal && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="max-w-lg w-full max-h-[88dvh] overflow-y-auto bg-white dark:bg-[#1B1D26] rounded-2xl border border-black/10 dark:border-white/10 p-4 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-lg font-bold">VD Player Privacy Commitment</h2>
                <button
                  onClick={() => setShowPrivacyModal(false)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
                  aria-label="Close privacy policy"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="space-y-3 text-sm text-[#6E7080] dark:text-[#A8AAB8] leading-relaxed">
                <p>
                  All imported videos, playlists, playback history, and bookmarks remain stored
                  locally inside your browser&apos;s IndexedDB storage.
                </p>
                <p>
                  Videos moved to the Private Folder are encrypted locally with AES-GCM 256-bit
                  keys derived from your PIN via PBKDF2 (100,000 SHA-256 iterations). Plaintext
                  PINs are never stored.
                </p>
                <p>
                  Internet access is only used when you explicitly stream an external video URL or
                  request optional AI subtitle translation.
                </p>
              </div>
              <div className="mt-6 flex justify-end">
                <button
                  onClick={() => setShowPrivacyModal(false)}
                  className="px-5 py-2.5 rounded-xl bg-[#5145E5] text-white text-sm font-semibold"
                >
                  Understood
                </button>
              </div>
            </div>
          </div>
        )}

        {showAuthModal && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="relative max-w-md w-full my-auto">
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                aria-label="Close sign in modal"
                className="absolute right-4 top-4 z-10 min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-[#6E7080] hover:text-[#191A23] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="w-5 h-5" />
              </button>
              <AuthAccountView
                compactModal
                onSuccessClose={() => {
                  setShowAuthModal(false);
                  if (profile.signedIn && profile.gmailVerified) {
                    completeOnboarding();
                  }
                }}
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  if (launchStage === 'onboarding') {
    const slide = SLIDES[slideIndex];
    const SlideIcon = slide.icon;
    return (
      <div className="min-h-dvh bg-[#F7F7FC] dark:bg-[#111218] text-[#191A23] dark:text-white flex flex-col justify-between p-4 sm:p-6 lg:p-12">
        <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-2">
          <BrandLogo />
          <button
            onClick={() => setLaunchStage('permissions')}
            className="min-h-[44px] px-4 text-sm font-medium text-[#6E7080] dark:text-[#A8AAB8] hover:text-[#191A23] dark:hover:text-white"
          >
            Skip
          </button>
        </header>

        <main className="max-w-5xl w-full mx-auto my-5 sm:my-8 grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8 items-stretch">
          <div className="md:col-span-6">
            <div className="h-48 sm:h-72 md:h-full min-h-[200px] sm:min-h-[300px] rounded-2xl overflow-hidden bg-[#1B1D26] border border-black/10 dark:border-white/10 relative">
              <img
                src={slide.image}
                alt={slide.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#111218]/75 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-4 inline-flex items-center gap-2 text-white text-xs font-medium">
                <SlideIcon className="w-4 h-4 text-[#766AF2]" />
                <span>
                  Step {slideIndex + 1} of {SLIDES.length}
                </span>
              </div>
            </div>
          </div>

          <div className="md:col-span-6 flex flex-col justify-center">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance">
              {slide.title}
            </h2>
            <ul className="mt-6 space-y-4">
              {slide.points.map((pt) => (
                <li key={pt} className="flex items-start gap-3 text-sm sm:text-base text-[#6E7080] dark:text-[#A8AAB8]">
                  <CheckCircle2 className="w-5 h-5 text-[#5145E5] dark:text-[#766AF2] shrink-0 mt-0.5" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>

            <div className="mt-10 flex items-center gap-2">
              {SLIDES.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setSlideIndex(idx)}
                  aria-label={`Go to slide ${idx + 1}`}
                  className={`h-2 rounded-full transition-all ${
                    idx === slideIndex
                      ? 'w-8 bg-[#5145E5]'
                      : 'w-2 bg-[#6E7080]/30 hover:bg-[#6E7080]/60'
                  }`}
                />
              ))}
            </div>

            <div className="mt-8 flex items-center justify-between gap-4">
              <button
                onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
                disabled={slideIndex === 0}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-black/10 dark:border-white/10 text-sm font-medium disabled:opacity-40 inline-flex items-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Previous
              </button>

              {slideIndex < SLIDES.length - 1 ? (
                <button
                  onClick={() => setSlideIndex((i) => i + 1)}
                  className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  Next
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={() => setLaunchStage('permissions')}
                  className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  Get Started
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </main>
        <div />
      </div>
    );
  }

  if (launchStage === 'permissions') {
    return (
      <div className="min-h-dvh bg-[#F7F7FC] dark:bg-[#111218] text-[#191A23] dark:text-white flex flex-col justify-between p-4 sm:p-6 lg:p-12">
        <header className="max-w-4xl w-full mx-auto flex items-center justify-between gap-2">
          <BrandLogo />
          <button
            onClick={() => setLaunchStage('onboarding')}
            className="min-h-[44px] px-4 text-sm font-medium text-[#6E7080] dark:text-[#A8AAB8]"
          >
            Back
          </button>
        </header>

        <main className="max-w-4xl w-full mx-auto my-5 sm:my-8">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Media Access & Permissions
          </h1>
          <p className="mt-2 text-sm text-[#6E7080] dark:text-[#A8AAB8] max-w-2xl">
            VD Player uses scoped file access and browser storage so your videos stay private on
            your device. Grant only what you need.
          </p>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="video/*,.mkv,.avi,.mov,.flv,.wmv,.webm,.m4v,.3gp,.ts,.mpeg,.mpg"
            className="hidden"
            onChange={handleLocalImportChange}
          />
          <input
            ref={folderInputRef}
            type="file"
            multiple
            webkitdirectory=""
            className="hidden"
            onChange={handleLocalImportChange}
          />

          <div className="mt-8 space-y-4">
            <div className="p-5 rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 rounded-xl bg-[#5145E5]/10 text-[#5145E5] dark:text-[#766AF2] flex items-center justify-center shrink-0">
                  <FolderOpen className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-base">Auto-List Device Videos</h3>
                    <span
                      className={`text-xs font-medium ${
                        mediaAccessStatus === 'granted'
                          ? 'text-emerald-500'
                          : mediaAccessStatus === 'denied'
                            ? 'text-amber-500'
                            : 'text-[#6E7080] dark:text-[#A8AAB8]'
                      }`}
                    >
                      ·{' '}
                      {mediaAccessStatus === 'granted'
                        ? 'Granted'
                        : mediaAccessStatus === 'denied'
                          ? 'Permission Cancelled'
                          : 'Recommended'}
                    </span>
                  </div>
                  <p className="text-sm text-[#6E7080] dark:text-[#A8AAB8] mt-1">
                    Grant one-time access to your Videos, Movies, or Camera folder so VD Player
                    automatically lists videos on this phone, tablet, or PC whenever you launch or sign in.
                  </p>
                  {mediaAccessStatus === 'denied' && (
                    <p className="mt-1.5 text-xs text-amber-500 inline-flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      Folder access wasn&apos;t granted. Tap Retry to select a folder, or choose individual files.
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
                <button
                  onClick={handleConnectDeviceAccess}
                  className="flex-1 sm:flex-initial justify-center min-h-[44px] px-4 py-2 rounded-xl bg-[#5145E5] text-white text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5"
                >
                  {mediaAccessStatus === 'denied' ? (
                    <RefreshCw className="w-4 h-4" />
                  ) : (
                    <FolderOpen className="w-4 h-4" />
                  )}
                  {mediaAccessStatus === 'denied' ? 'Retry Access' : 'Link Device Folder'}
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 sm:flex-initial justify-center min-h-[44px] px-4 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5"
                >
                  <Upload className="w-4 h-4" />
                  Pick Files
                </button>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 rounded-xl bg-[#5145E5]/10 text-[#5145E5] dark:text-[#766AF2] flex items-center justify-center shrink-0">
                  <HardDrive className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-base">Persistent Local Database</h3>
                    <span className="text-xs font-medium text-[#6E7080] dark:text-[#A8AAB8]">
                      · {persistStatus === 'granted' ? 'Granted' : persistStatus === 'prompt' ? 'Standard' : 'Browser Managed'}
                    </span>
                  </div>
                  <p className="text-sm text-[#6E7080] dark:text-[#A8AAB8] mt-1">
                    Requests persistent IndexedDB storage so playlists, bookmarks, and encrypted
                    vault videos are retained across sessions.
                  </p>
                </div>
              </div>
              <button
                onClick={handleRequestPersistStorage}
                disabled={persistStatus === 'granted'}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold whitespace-nowrap disabled:opacity-60"
              >
                {persistStatus === 'granted' ? 'Enabled' : 'Enable Persistence'}
              </button>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 rounded-xl bg-[#5145E5]/10 text-[#5145E5] dark:text-[#766AF2] flex items-center justify-center shrink-0">
                  <Bell className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-base">Playback & Sleep Timer Alerts</h3>
                    <span
                      className={`text-xs font-medium ${
                        notifStatus === 'granted'
                          ? 'text-emerald-500'
                          : notifStatus === 'denied'
                            ? 'text-amber-500'
                            : 'text-[#6E7080] dark:text-[#A8AAB8]'
                      }`}
                    >
                      · {notifStatus === 'granted' ? 'Granted' : notifStatus === 'denied' ? 'Blocked in Browser' : 'Not Requested'}
                    </span>
                  </div>
                  <p className="text-sm text-[#6E7080] dark:text-[#A8AAB8] mt-1">
                    Optional notifications when media scans finish or sleep timers end.
                  </p>
                  {notifStatus === 'denied' && (
                    <p className="mt-1.5 text-xs text-amber-500 inline-flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      Permission blocked. Open your browser&apos;s site settings to re-enable notifications.
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
                {notifStatus === 'denied' && (
                  <button
                    onClick={() => setShowPermissionHelp(true)}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-amber-500/40 text-amber-500 text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    Settings Help
                  </button>
                )}
                <button
                  onClick={handleRequestNotifications}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold whitespace-nowrap"
                >
                  {notifStatus === 'granted' ? 'Allowed' : notifStatus === 'denied' ? 'Retry' : 'Allow Alerts'}
                </button>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <Wifi className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${isOnline ? 'text-emerald-500' : 'text-amber-500'}`} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold">Network & Casting Connectivity</p>
                  <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8]">
                    {isOnline
                      ? 'Online — ready for HLS streaming, Chromecast, and optional account sync.'
                      : 'Offline — local playback, library browsing, and Private Vault remain fully functional.'}
                  </p>
                </div>
              </div>
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-lg self-start sm:self-auto shrink-0 ${
                  isOnline ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'
                }`}
              >
                {isOnline ? 'Connected' : 'Offline Mode'}
              </span>
            </div>
          </div>

          <div className="mt-8 flex flex-col-reverse sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-between gap-3 sm:gap-4">
            <button
              onClick={() => completeOnboarding()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-black/10 dark:border-white/10 text-sm font-medium text-center"
            >
              Continue with Empty Library
            </button>
            <button
              onClick={() => handleScanLocalAndSamples(true)}
              className="min-h-[48px] px-6 sm:px-7 py-3 rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              Scan & Initialize Sample HD Library
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </main>

        {showPermissionHelp && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="max-w-md w-full max-h-[88dvh] overflow-y-auto bg-white dark:bg-[#1B1D26] rounded-2xl border border-black/10 dark:border-white/10 p-4 sm:p-6">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-lg font-bold">Manage Browser Permissions</h2>
                <button
                  onClick={() => setShowPermissionHelp(false)}
                  aria-label="Close settings help"
                  className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2.5 text-sm text-[#6E7080] dark:text-[#A8AAB8] list-decimal list-inside">
                <li>Click the lock or site-info icon in your browser&apos;s address bar.</li>
                <li>Open <strong>Site settings</strong> (or <strong>Permissions</strong>).</li>
                <li>Set <strong>Notifications</strong> or <strong>File access</strong> to <strong>Allow</strong>.</li>
                <li>Return here and tap <strong>Retry</strong>.</li>
              </ol>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  onClick={() => {
                    setShowPermissionHelp(false);
                    handleRequestNotifications();
                  }}
                  className="px-4 py-2 rounded-xl bg-[#5145E5] text-white text-xs font-semibold"
                >
                  Retry Now
                </button>
              </div>
            </div>
          </div>
        )}
        <div />
      </div>
    );
  }

  // Scanning Stage
  return (
    <div className="min-h-dvh bg-[#F7F7FC] dark:bg-[#111218] text-[#191A23] dark:text-white flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-md w-full bg-white dark:bg-[#1B1D26] rounded-2xl border border-black/10 dark:border-white/10 p-5 sm:p-8 text-center">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#5145E5]/10 text-[#5145E5] dark:text-[#766AF2] flex items-center justify-center mb-5">
          {scanFinished && !isScanning ? (
            <CheckCircle2 className="w-7 h-7 text-emerald-500" />
          ) : (
            <HardDrive className="w-7 h-7 animate-pulse" />
          )}
        </div>

        <h2 className="font-display text-2xl font-bold">
          {scanFinished && !isScanning
            ? videos.length === 0
              ? 'No Videos Found Yet'
              : 'Scan Complete'
            : 'Scanning Video Library'}
        </h2>
        <p className="text-sm text-[#6E7080] dark:text-[#A8AAB8] mt-2">
          {scanFinished && !isScanning
            ? videos.length === 0
              ? 'Your scanned selection did not contain playable video files. You can pick another folder or continue to the dashboard.'
              : `${videos.length} playable video${videos.length === 1 ? '' : 's'} indexed with thumbnails and metadata.`
            : scanStatus.label
              ? `Indexing: ${scanStatus.label}`
              : 'Preparing media metadata & thumbnail generator...'}
        </p>

        <div className="mt-6">
          <div className="flex justify-between text-xs font-mono-nums text-[#6E7080] dark:text-[#A8AAB8] mb-2">
            <span>
              {scanStatus.total > 0
                ? `${scanStatus.current} / ${scanStatus.total} items`
                : `${videos.length} videos found`}
            </span>
            <span>
              {scanFinished
                ? '100%'
                : scanStatus.total > 0
                  ? `${Math.round((scanStatus.current / scanStatus.total) * 100)}%`
                  : 'Working'}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full bg-[#5145E5] transition-all duration-300"
              style={{
                width: scanFinished
                  ? '100%'
                  : scanStatus.total > 0
                    ? `${Math.round((scanStatus.current / scanStatus.total) * 100)}%`
                    : '35%',
              }}
            />
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {!scanFinished && (
            <button
              onClick={() => {
                cancelledRef.current = true;
                completeOnboarding();
              }}
              className="min-h-[44px] px-5 py-2 rounded-xl border border-black/10 dark:border-white/10 text-sm font-medium"
            >
              Cancel & Go Home
            </button>
          )}
          {scanFinished && videos.length === 0 && (
            <button
              onClick={() => setLaunchStage('permissions')}
              className="min-h-[44px] px-5 py-2 rounded-xl border border-black/10 dark:border-white/10 text-sm font-medium"
            >
              Choose Another Folder
            </button>
          )}
          {scanFinished && (
            <button
              onClick={() => completeOnboarding()}
              className="min-h-[44px] px-6 py-2 rounded-xl bg-[#5145E5] text-white text-sm font-semibold"
            >
              Open Dashboard
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
