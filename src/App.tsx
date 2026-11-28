import React, { useState } from 'react';
import { PlayerProvider, usePlayer } from './context/PlayerContext';
import { OnboardingFlow } from './components/OnboardingFlow';
import { AppShell } from './components/AppShell';
import { HomeDashboard } from './components/HomeDashboard';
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
import { VideoPlayerOverlay } from './components/VideoPlayerOverlay';
import { VideoInfoModal } from './components/VideoInfoModal';
import {
  AddToPlaylistModal,
  MoveToFolderModal,
  ToastStack,
} from './components/ActionModals';

const VDPlayerWorkspace: React.FC = () => {
  const { launchStage, route } = usePlayer();
  const [playlistModalVideoIds, setPlaylistModalVideoIds] = useState<string[] | null>(null);
  const [moveModalVideoIds, setMoveModalVideoIds] = useState<string[] | null>(null);

  if (launchStage !== 'ready') {
    return (
      <>
        <OnboardingFlow />
        <ToastStack />
      </>
    );
  }

  const renderRoute = () => {
    switch (route) {
      case 'home':
        return (
          <HomeDashboard
            onOpenPlaylistModal={(ids) => setPlaylistModalVideoIds(ids)}
            onOpenMoveModal={(ids) => setMoveModalVideoIds(ids)}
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
      case 'help':
        return <HelpSupportView />;
      default:
        return (
          <HomeDashboard
            onOpenPlaylistModal={(ids) => setPlaylistModalVideoIds(ids)}
            onOpenMoveModal={(ids) => setMoveModalVideoIds(ids)}
          />
        );
    }
  };

  return (
    <>
      <AppShell>{renderRoute()}</AppShell>
      <VideoPlayerOverlay />
      <VideoInfoModal />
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
    <PlayerProvider>
      <VDPlayerWorkspace />
    </PlayerProvider>
  );
}
