import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckSquare,
  Eye,
  EyeOff,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Heart,
  ListPlus,
  Pencil,
  Play,
  RefreshCw,
  ShieldBan,
  Smartphone,
  Square,
  Trash2,
  Unlink,
  Upload,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { formatBytes, formatDuration } from '../utils/formatters';
import { supportsWebkitDirectoryFallback } from '../utils/deviceLibrary';
import { VideoCard } from './VideoCard';
import { ConfirmModal } from './ActionModals';

interface FoldersFileManagerViewProps {
  mode: 'folders' | 'file-manager';
  onOpenPlaylistModal: (videoIds: string[]) => void;
  onOpenMoveModal: (videoIds: string[]) => void;
}

export const FoldersFileManagerView: React.FC<FoldersFileManagerViewProps> = ({
  mode,
  onOpenPlaylistModal,
  onOpenMoveModal,
}) => {
  const {
    folders,
    videos,
    storageEstimate,
    createFolder,
    renameFolder,
    deleteFolder,
    toggleFolderHidden,
    toggleFolderExcluded,
    createPlaylist,
    playVideo,
    importFiles,
    moveToTrash,
    toggleFavorite,
    deviceDirectories,
    connectDeviceFolder,
    reconnectDeviceDirectories,
    syncAllDeviceDirectories,
    unlinkDeviceDirectory,
    isScanning,
    pendingFolderId,
    setPendingFolderId,
  } = usePlayer();

  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [fmTab, setFmTab] = useState<'folders' | 'files'>('folders');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showHidden, setShowHidden] = useState(mode === 'file-manager');
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [draftFolderName, setDraftFolderName] = useState('');
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<{
    id: string;
    name: string;
    count: number;
  } | null>(null);

  useEffect(() => {
    if (pendingFolderId) {
      setActiveFolderId(pendingFolderId);
      setPendingFolderId(null);
    }
  }, [pendingFolderId, setPendingFolderId]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderScanRef = useRef<HTMLInputElement>(null);
  const fallbackFileScanRef = useRef<HTMLInputElement>(null);

  const handleConnectFolder = async () => {
    const res = await connectDeviceFolder();
    if (res.fallbackNeeded) {
      if (supportsWebkitDirectoryFallback()) {
        folderScanRef.current?.click();
      } else {
        fallbackFileScanRef.current?.click();
      }
    }
  };

  const activeFolder = folders.find((f) => f.id === activeFolderId) || null;
  const folderVideos = activeFolder
    ? videos.filter((v) => v.folderId === activeFolder.id)
    : [];

  const totalLibraryBytes = videos.reduce((acc, v) => acc + (v.sizeBytes || 0), 0);

  const formatBreakdown = useMemo(() => {
    const map = new Map<string, { ext: string; count: number; bytes: number }>();
    for (const v of videos) {
      const ext = (v.extension || 'OTHER').toUpperCase();
      const prev = map.get(ext) || { ext, count: 0, bytes: 0 };
      prev.count += 1;
      prev.bytes += v.sizeBytes || 0;
      map.set(ext, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.bytes - a.bytes);
  }, [videos]);

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    await createFolder(newFolderName);
    setNewFolderName('');
    setCreatingFolder(false);
  };

  const handleRenameFolderSubmit = async (e: React.FormEvent, folderId: string) => {
    e.preventDefault();
    await renameFolder(folderId, draftFolderName);
    setRenamingFolderId(null);
  };

  const toggleSelectFile = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleDeleteFolder = (folderId: string, folderName: string, itemCount: number) => {
    setConfirmDeleteTarget({ id: folderId, name: folderName, count: itemCount });
  };

  const confirmFolderRemoval = async () => {
    if (!confirmDeleteTarget) return;
    await deleteFolder(confirmDeleteTarget.id);
    if (activeFolderId === confirmDeleteTarget.id) setActiveFolderId(null);
    setConfirmDeleteTarget(null);
  };

  if (activeFolder) {
    return (
      <div className="space-y-6">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="video/*,.mkv,.avi,.mov,.flv,.wmv,.webm,.m4v,.3gp,.ts,.mpeg,.mpg"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) importFiles(e.target.files, activeFolder.name);
            e.target.value = '';
          }}
        />

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setActiveFolderId(null)}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 flex items-center justify-center"
              aria-label="Back to folders"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="font-display text-2xl font-bold">{activeFolder.name}</h1>
              <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums">
                {activeFolder.path} · {folderVideos.length} videos ·{' '}
                {formatBytes(folderVideos.reduce((a, v) => a + v.sizeBytes, 0))}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {folderVideos.length > 0 && (
              <>
                <button
                  onClick={() => playVideo(folderVideos[0], folderVideos)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#5145E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5 fill-white" />
                  Play Folder
                </button>
                <button
                  onClick={() =>
                    createPlaylist(activeFolder.name, folderVideos.map((v) => v.id))
                  }
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <ListPlus className="w-3.5 h-3.5" />
                  Create Playlist
                </button>
              </>
            )}
            <button
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              Import Here
            </button>
          </div>
        </div>

        {folderVideos.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 p-10 text-center">
            <Folder className="w-10 h-10 mx-auto text-[#6E7080] mb-3" />
            <h2 className="font-display text-lg font-bold">Folder is Empty</h2>
            <p className="text-sm text-[#6E7080] dark:text-[#A8AAB8] mt-1">
              Import videos directly into {activeFolder.name} or move existing clips here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
            {folderVideos.map((v) => (
              <VideoCard
                key={v.id}
                video={v}
                queue={folderVideos}
                onAddToPlaylistClick={(id) => onOpenPlaylistModal([id])}
                onMoveClick={(id) => onOpenMoveModal([id])}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  const displayedFolders = folders.filter((f) => (showHidden ? true : !f.isHidden));

  return (
    <div className="space-y-6">
      <input
        ref={folderScanRef}
        type="file"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) importFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={fallbackFileScanRef}
        type="file"
        multiple
        accept="video/*,.mkv,.avi,.mov,.flv,.wmv,.webm,.m4v,.3gp,.ts,.mpeg,.mpg"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) importFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">
            {mode === 'file-manager' ? 'File Manager & Storage' : 'Video Folders'}
          </h1>
          <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mt-0.5">
            {displayedFolders.length} folders · {videos.length} indexed files
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === 'file-manager' && (
            <div className="inline-flex rounded-xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 p-1">
              <button
                onClick={() => {
                  setFmTab('folders');
                  setSelectedIds([]);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  fmTab === 'folders'
                    ? 'bg-[#5145E5] text-white'
                    : 'text-[#6E7080] dark:text-[#A8AAB8]'
                }`}
              >
                Folders
              </button>
              <button
                onClick={() => setFmTab('files')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  fmTab === 'files'
                    ? 'bg-[#5145E5] text-white'
                    : 'text-[#6E7080] dark:text-[#A8AAB8]'
                }`}
              >
                All Files ({videos.length})
              </button>
            </div>
          )}

          <button
            onClick={() => setShowHidden((s) => !s)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            {showHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {showHidden ? 'Hide Hidden' : 'Show Hidden'}
          </button>
          <button
            onClick={handleConnectFolder}
            disabled={isScanning}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Link Device Folder
          </button>
          <button
            onClick={() => setCreatingFolder(true)}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#5145E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            New Folder
          </button>
        </div>
      </div>

      {/* Linked Device Directories (Auto-Synced Without Copying) */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-4 h-4 text-[#5145E5] dark:text-[#766AF2]" />
            <div>
              <h2 className="font-display text-sm font-bold">Auto-Synced Device Folders</h2>
              <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8]">
                Linked folders list videos directly from your phone, tablet, or PC on launch without copying files.
              </p>
            </div>
          </div>
          {deviceDirectories.length > 0 && (
            <button
              onClick={() => syncAllDeviceDirectories(true)}
              disabled={isScanning}
              className="min-h-[36px] px-3 py-1.5 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
              Sync All
            </button>
          )}
        </div>

        {deviceDirectories.length === 0 ? (
          <div className="pt-1 flex flex-wrap items-center justify-between gap-3 text-xs text-[#6E7080] dark:text-[#A8AAB8]">
            <span>No device folders linked yet. Link your Videos, Movies, Camera, or Downloads folder once.</span>
            <button
              onClick={handleConnectFolder}
              className="px-3.5 py-2 rounded-xl bg-[#5145E5]/10 text-[#5145E5] dark:text-[#766AF2] font-semibold"
            >
              Connect Device Folder
            </button>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-2.5 pt-1">
            {deviceDirectories.map((dir) => (
              <div
                key={dir.id}
                className="p-3 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/6 dark:border-white/6 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{dir.name}</p>
                  <p className="text-[11px] text-[#6E7080] dark:text-[#A8AAB8]">
                    {dir.permission === 'granted' ? 'Auto-sync active' : 'Reconnect required'} ·{' '}
                    {new Date(dir.lastSyncedAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {dir.permission !== 'granted' ? (
                    <button
                      onClick={() => reconnectDeviceDirectories()}
                      className="px-2.5 py-1.5 rounded-lg bg-[#5145E5] text-white text-[11px] font-semibold"
                    >
                      Reconnect
                    </button>
                  ) : (
                    <button
                      onClick={() => syncAllDeviceDirectories(false)}
                      title="Refresh folder"
                      className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-[#6E7080]"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    onClick={() => unlinkDeviceDirectory(dir.id)}
                    title="Unlink device folder"
                    className="p-1.5 rounded-lg hover:bg-rose-500/10 text-[#6E7080] hover:text-rose-500"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {mode === 'file-manager' && (
        <div className="p-5 rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 space-y-4">
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#5145E5]/10 text-[#5145E5] dark:text-[#766AF2] flex items-center justify-center">
                <HardDrive className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8]">Video Storage Used</p>
                <p className="font-mono-nums text-lg font-bold">{formatBytes(totalLibraryBytes)}</p>
              </div>
            </div>
            <div>
              <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8]">IndexedDB Total Usage</p>
              <p className="font-mono-nums text-lg font-bold mt-0.5">
                {formatBytes(storageEstimate.usageBytes)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8]">Available Browser Quota</p>
              <p className="font-mono-nums text-lg font-bold mt-0.5">
                {storageEstimate.quotaBytes > 0
                  ? formatBytes(Math.max(0, storageEstimate.quotaBytes - storageEstimate.usageBytes))
                  : 'Dynamic'}
              </p>
            </div>
          </div>

          {formatBreakdown.length > 0 && (
            <div className="pt-3 border-t border-black/6 dark:border-white/6 flex flex-wrap gap-2">
              {formatBreakdown.map((item) => (
                <div
                  key={item.ext}
                  className="px-3 py-1.5 rounded-lg bg-[#F7F7FC] dark:bg-[#111218] border border-black/6 dark:border-white/6 text-xs font-mono-nums"
                >
                  <span className="font-semibold text-[#5145E5] dark:text-[#766AF2]">{item.ext}</span>{' '}
                  · {item.count} files · {formatBytes(item.bytes)}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {creatingFolder && (
        <form
          onSubmit={handleCreateFolder}
          className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#1B1D26] border border-[#5145E5] flex flex-wrap items-center gap-2.5 sm:gap-3"
        >
          <input
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="Enter folder name (e.g. Travel 2026)"
            autoFocus
            className="flex-1 min-w-[180px] w-full sm:w-auto h-10 px-3 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-sm outline-none"
          />
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={() => setCreatingFolder(false)}
              className="h-10 px-4 rounded-xl text-xs font-medium text-[#6E7080]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-10 px-5 rounded-xl bg-[#5145E5] text-white text-xs font-semibold"
            >
              Create
            </button>
          </div>
        </form>
      )}

      {mode === 'file-manager' && fmTab === 'files' ? (
        <div className="space-y-4">
          {/* Batch Action Bar */}
          <div className="p-3 rounded-xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                onClick={() =>
                  setSelectedIds(
                    selectedIds.length === videos.length ? [] : videos.map((v) => v.id)
                  )
                }
                className="px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {selectedIds.length === videos.length && videos.length > 0 ? (
                  <CheckSquare className="w-3.5 h-3.5 text-[#5145E5]" />
                ) : (
                  <Square className="w-3.5 h-3.5" />
                )}
                {selectedIds.length === videos.length && videos.length > 0
                  ? 'Deselect All'
                  : 'Select All'}
              </button>
              <span className="text-xs font-mono-nums text-[#6E7080] dark:text-[#A8AAB8]">
                {selectedIds.length} selected
              </span>
            </div>

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => onOpenMoveModal(selectedIds)}
                  className="px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <FolderInput className="w-3.5 h-3.5" />
                  Move / Copy
                </button>
                <button
                  onClick={() => onOpenPlaylistModal(selectedIds)}
                  className="px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <ListPlus className="w-3.5 h-3.5" />
                  Add to Playlist
                </button>
                <button
                  onClick={async () => {
                    for (const id of selectedIds) {
                      const target = videos.find((v) => v.id === id);
                      if (target && !target.isFavorite) await toggleFavorite(id);
                    }
                    setSelectedIds([]);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Heart className="w-3.5 h-3.5" />
                  Favorite
                </button>
                <button
                  onClick={async () => {
                    await moveToTrash(selectedIds);
                    setSelectedIds([]);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-500/10 text-rose-500 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Move to Trash
                </button>
              </div>
            )}
          </div>

          {videos.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 p-10 text-center">
              <HardDrive className="w-10 h-10 mx-auto text-[#6E7080] mb-3" />
              <p className="text-sm text-[#6E7080] dark:text-[#A8AAB8]">No indexed video files yet.</p>
            </div>
          ) : (
            <div className="divide-y divide-black/6 dark:divide-white/6 rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 overflow-hidden">
              {videos.map((v) => {
                const isSelected = selectedIds.includes(v.id);
                return (
                  <div
                    key={v.id}
                    className={`px-3 sm:px-4 py-3 flex items-center justify-between gap-2 sm:gap-3 ${
                      isSelected ? 'bg-[#5145E5]/5' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                      <button
                        onClick={() => toggleSelectFile(v.id)}
                        aria-label={`Select ${v.title}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#6E7080] shrink-0"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-[#5145E5]" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        onClick={() => playVideo(v, videos)}
                        className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 text-left"
                      >
                        <div className="w-14 sm:w-16 aspect-video rounded-lg overflow-hidden bg-[#111218] shrink-0">
                          {v.thumbnailDataUrl && (
                            <img
                              src={v.thumbnailDataUrl}
                              alt={v.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{v.title}</p>
                          <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums truncate">
                            /{v.folderName} · {v.extension} · {formatDuration(v.duration)} ·{' '}
                            {formatBytes(v.sizeBytes)}
                          </p>
                        </div>
                      </button>
                    </div>

                    <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                      <button
                        onClick={() => onOpenMoveModal([v.id])}
                        title="Move or Copy"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-[#6E7080]"
                      >
                        <FolderInput className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => moveToTrash([v.id])}
                        title="Move to Trash"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-rose-500/10 text-rose-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {displayedFolders.map((folder) => {
            const items = videos.filter((v) => v.folderId === folder.id);
            const bytes = items.reduce((a, v) => a + v.sizeBytes, 0);
            return (
              <div
                key={folder.id}
                className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 p-4 sm:p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      onClick={() => setActiveFolderId(folder.id)}
                      className="flex items-center gap-3 text-left min-w-0 flex-1"
                    >
                      <div className="w-11 h-11 rounded-xl bg-[#5145E5]/10 text-[#5145E5] dark:text-[#766AF2] flex items-center justify-center shrink-0">
                        <Folder className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        {renamingFolderId === folder.id ? (
                          <form onSubmit={(e) => handleRenameFolderSubmit(e, folder.id)}>
                            <input
                              value={draftFolderName}
                              onChange={(e) => setDraftFolderName(e.target.value)}
                              onClick={(e) => e.stopPropagation()}
                              autoFocus
                              className="w-full min-w-0 px-2 py-1 text-sm rounded-lg bg-[#F7F7FC] dark:bg-[#111218] border border-[#5145E5] outline-none"
                            />
                          </form>
                        ) : (
                          <p className="font-semibold text-base truncate">{folder.name}</p>
                        )}
                        <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums mt-0.5">
                          {items.length} videos · {formatBytes(bytes)}
                        </p>
                      </div>
                    </button>
                  </div>

                  {(folder.isHidden || folder.isExcluded) && (
                    <p className="mt-2 text-xs text-amber-500">
                      {folder.isHidden ? 'Hidden from Home' : ''}
                      {folder.isHidden && folder.isExcluded ? ' · ' : ''}
                      {folder.isExcluded ? 'Excluded from auto-scan' : ''}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-black/6 dark:border-white/6">
                  <button
                    onClick={() => setActiveFolderId(folder.id)}
                    className="text-xs font-semibold text-[#5145E5] dark:text-[#766AF2]"
                  >
                    Open Folder
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        setRenamingFolderId(folder.id);
                        setDraftFolderName(folder.name);
                      }}
                      title="Rename folder"
                      className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-[#6E7080]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => toggleFolderHidden(folder.id)}
                      title={folder.isHidden ? 'Unhide folder' : 'Hide folder'}
                      className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-[#6E7080]"
                    >
                      {folder.isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      onClick={() => toggleFolderExcluded(folder.id)}
                      title={folder.isExcluded ? 'Include in scan' : 'Exclude from scan'}
                      className={`p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 ${
                        folder.isExcluded ? 'text-amber-500' : 'text-[#6E7080]'
                      }`}
                    >
                      <ShieldBan className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteFolder(folder.id, folder.name, items.length)}
                      title="Delete folder"
                      className="p-2 rounded-lg hover:bg-rose-500/10 text-[#6E7080] hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmDeleteTarget)}
        title={confirmDeleteTarget ? `Delete "${confirmDeleteTarget.name}"?` : 'Delete folder'}
        description={
          confirmDeleteTarget && confirmDeleteTarget.count > 0
            ? `This removes the folder "${confirmDeleteTarget.name}" and moves its ${confirmDeleteTarget.count} video(s) to Trash.`
            : `This removes the empty folder "${confirmDeleteTarget?.name || ''}".`
        }
        confirmLabel="Delete Folder"
        onConfirm={confirmFolderRemoval}
        onCancel={() => setConfirmDeleteTarget(null)}
      />
    </div>
  );
};
