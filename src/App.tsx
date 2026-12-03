import React, { Component, ErrorInfo, ReactNode, useState } from 'react';
import { PlayerProvider, usePlayer } from './context/PlayerContext';
import { OnboardingFlow } from './components/OnboardingFlow';
import { AppShell } from './components/AppShell';
import { BrandLogo } from './components/BrandLogo';
import { HomeDashboard } from './components/HomeDashboard';
import { MusicView } from './components/MusicView';
import { LibraryView } from './components/LibraryView';
import { FoldersFileManagerView } from './components/FoldersFileManagerView';
import { PlaylistsView } from './components/PlaylistsView';
import { PrivateVaultView } from './components/PrivateVaultView';
import {
  HistoryView,
  StreamingView,
  TrashView,
} from './components/StreamingTrashHistoryViews';
import { SettingsView } from './components/SettingsView';
import { HelpSupportView } from './components/HelpSupportView';
import { AuthAccountView } from './components/AuthAccountView';
import { PremiumView } from './components/PremiumView';
import { VideoPlayerOverlay } from './components/VideoPlayerOverlay';
import { VideoInfoModal } from './components/VideoInfoModal';
import { CastDialog } from './components/CastDialog';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  AddToPlaylistModal,
  MoveToFolderModal,
  ToastStack,
} from './components/ActionModals';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('VD Player ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-[#F7F7FC] dark:bg-[#141416] text-[#191A23] dark:text-white flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#242427] border border-black/10 dark:border-white/10 p-6 space-y-4">
            <h1 className="font-display text-xl font-bold">Something went wrong</h1>
            <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#22C55E] text-white text-xs font-semibold"
            >
              Reload VD Player
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const VDPlayerWorkspace: React.FC = () => {
  const {
    launchStage,
    route,
    profile,
    pendingVerificationEmail,
    gmailAuthorizedNotice,
    castDialogOpen,
    setCastDialogOpen,
    activeSession,
    preferences,
  } = usePlayer();
  const [playlistModalVideoIds, setPlaylistModalVideoIds] = useState<string[] | null>(null);
  const [moveModalVideoIds, setMoveModalVideoIds] = useState<string[] | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  if (launchStage !== 'ready') {
    return (
      <>
        <OnboardingFlow />
        <ToastStack />
      </>
    );
  }

  // Only allow Firebase-verified users to access the main dashboard, and show Gmail Authorized confirmation when just verified
  const isVerifiedAccount =
    profile.signedIn &&
    Boolean(profile.gmailVerified) &&
    !pendingVerificationEmail &&
    !(gmailAuthorizedNotice?.ok && gmailAuthorizedNotice.accountReady);

  if (!isVerifiedAccount) {
    return (
      <div className="min-h-dvh bg-[#F7F7FC] dark:bg-[#141416] text-[#191A23] dark:text-white flex flex-col justify-between p-4 sm:p-6">
        <header className="max-w-md w-full mx-auto pt-2 flex justify-center">
          <BrandLogo subtitle="Verified Account Required" />
        </header>
        <main className="w-full my-auto">
          <AuthAccountView initialTab="signin" allowGuestContinue={false} />
        </main>
        <footer className="text-center text-xs text-[#6E7080] dark:text-[#A8AAB8] pb-2">
          VD Player · Verify your email with Firebase to unlock the dashboard
        </footer>
        <ToastStack />
      </div>
    );
  }

  const renderRoute = () => {
    switch (route) {
      case 'home':
        return (
          <HomeDashboard
            onOpenPlaylistModal={(ids) => setPlaylistModalVideoIds(ids)}
            onOpenMoveModal={(ids) => setMoveModalVideoIds(ids)}
            onOpenMobileDrawer={() => setMobileDrawerOpen(true)}
          />
        );
      case 'music':
        return (
          <MusicView
            onOpenPlaylistModal={(ids) => setPlaylistModalVideoIds(ids)}
            onOpenMoveModal={(ids) => setMoveModalVideoIds(ids)}
            onOpenMobileDrawer={() => setMobileDrawerOpen(true)}
          />
        );
      case 'all-videos':
        return (
          <LibraryView
            key="all"
            mode="all"
            onOpenPlaylistModal={(ids) => setPlaylistModalVideoIds(ids)}
            onOpenMoveModal={(ids) => setMoveModalVideoIds(ids)}
          />
        );
      case 'favorites':
        return (
          <LibraryView
            key="favorites"
            mode="favorites"
            onOpenPlaylistModal={(ids) => setPlaylistModalVideoIds(ids)}
            onOpenMoveModal={(ids) => setMoveModalVideoIds(ids)}
          />
        );
      case 'folders':
        return (
          <FoldersFileManagerView
            key="folders"
            mode="folders"
            onOpenPlaylistModal={(ids) => setPlaylistModalVideoIds(ids)}
            onOpenMoveModal={(ids) => setMoveModalVideoIds(ids)}
          />
        );
      case 'file-manager':
        return (
          <FoldersFileManagerView
            key="file-manager"
            mode="file-manager"
            onOpenPlaylistModal={(ids) => setPlaylistModalVideoIds(ids)}
            onOpenMoveModal={(ids) => setMoveModalVideoIds(ids)}
          />
        );
      case 'playlists':
        return <PlaylistsView />;
      case 'private':
        return <PrivateVaultView />;
      case 'streaming':
        return <StreamingView />;
      case 'history':
        return <HistoryView />;
      case 'trash':
        return <TrashView />;
      case 'settings':
        return <SettingsView />;
      case 'account':
        return <AuthAccountView />;
      case 'premium':
        return <PremiumView />;
      case 'help':
        return <HelpSupportView />;
      default:
        return (
          <HomeDashboard
            onOpenPlaylistModal={(ids) => setPlaylistModalVideoIds(ids)}
            onOpenMoveModal={(ids) => setMoveModalVideoIds(ids)}
            onOpenMobileDrawer={() => setMobileDrawerOpen(true)}
          />
        );
    }
  };

  return (
    <>
      <AppShell
        mobileDrawerOpen={mobileDrawerOpen}
        onMobileDrawerOpenChange={setMobileDrawerOpen}
      >
        {renderRoute()}
      </AppShell>
      <VideoPlayerOverlay />
      <VideoInfoModal />
      {castDialogOpen && (
        <CastDialog
          videoEl={null}
          videoTitle={activeSession?.video.title || 'VD Player Media'}
          streamUrl={activeSession && !activeSession.isObjectUrl ? activeSession.srcUrl : undefined}
          contentType={activeSession?.video.mimeType}
          thumbnailUrl={activeSession?.video.thumbnailDataUrl}
          isLocalObjectUrl={Boolean(activeSession?.isObjectUrl)}
          customReceiverId={preferences.castReceiverAppId}
          onClose={() => setCastDialogOpen(false)}
        />
      )}
      <AddToPlaylistModal
        videoIds={playlistModalVideoIds}
        onClose={() => setPlaylistModalVideoIds(null)}
      />
      <MoveToFolderModal
        videoIds={moveModalVideoIds}
        onClose={() => setMoveModalVideoIds(null)}
      />
      <ToastStack />
    </>
  );
};

export default function App() {
  return (
    <AppErrorBoundary>
      <PlayerProvider>
        <OfflineIndicator />
        <VDPlayerWorkspace />
      </PlayerProvider>
    </AppErrorBoundary>
  );
}
