import React, { useState } from 'react';
import { Folder, ListVideo, Plus, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';

export const AddToPlaylistModal: React.FC<{
  videoIds: string[] | null;
  onClose: () => void;
}> = ({ videoIds, onClose }) => {
  const { playlists, addVideosToPlaylist, createPlaylist } = usePlayer();
  const [newName, setNewName] = useState('');

  if (!videoIds || videoIds.length === 0) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3.5 sm:p-4">
      <div className="max-w-md w-full max-h-[88dvh] overflow-y-auto bg-white dark:bg-[#1B1D26] rounded-2xl border border-black/10 dark:border-white/10 p-4 sm:p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-lg font-bold">
            Add {videoIds.length} Video{videoIds.length === 1 ? '' : 's'} to Playlist
          </h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            await createPlaylist(newName, videoIds);
            setNewName('');
            onClose();
          }}
          className="flex gap-2 mb-4"
        >
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New playlist name..."
            className="flex-1 h-10 px-3 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-xs outline-none"
          />
          <button
            type="submit"
            className="h-10 px-3.5 rounded-xl bg-[#5145E5] text-white text-xs font-semibold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Create
          </button>
        </form>

        <div className="space-y-2 max-h-60 overflow-y-auto">
          {playlists.length === 0 ? (
            <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] py-2">
              No existing playlists yet. Create one above.
            </p>
          ) : (
            playlists.map((pl) => (
              <button
                key={pl.id}
                onClick={async () => {
                  await addVideosToPlaylist(pl.id, videoIds);
                  onClose();
                }}
                className="w-full p-3 rounded-xl border border-black/8 dark:border-white/8 hover:border-[#5145E5] flex items-center justify-between text-left"
              >
                <span className="flex items-center gap-2.5 text-sm font-medium">
                  <ListVideo className="w-4 h-4 text-[#5145E5]" />
                  {pl.name}
                </span>
                <span className="font-mono-nums text-xs text-[#6E7080]">{pl.videoIds.length}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export const MoveToFolderModal: React.FC<{
  videoIds: string[] | null;
  onClose: () => void;
}> = ({ videoIds, onClose }) => {
  const { folders, moveVideoToFolder, copyVideoToFolder, createFolder } = usePlayer();
  const [mode, setMode] = useState<'move' | 'copy'>('move');
  const [newFolder, setNewFolder] = useState('');

  if (!videoIds || videoIds.length === 0) return null;

  const handleAction = async (folderId: string) => {
    for (const id of videoIds) {
      if (mode === 'move') await moveVideoToFolder(id, folderId);
      else await copyVideoToFolder(id, folderId);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3.5 sm:p-4">
      <div className="max-w-md w-full max-h-[88dvh] overflow-y-auto bg-white dark:bg-[#1B1D26] rounded-2xl border border-black/10 dark:border-white/10 p-4 sm:p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-display text-lg font-bold">
            {mode === 'move' ? 'Move' : 'Copy'} {videoIds.length} Video
            {videoIds.length === 1 ? '' : 's'}
          </h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] mb-4 text-xs font-semibold">
          <button
            onClick={() => setMode('move')}
            className={`py-1.5 rounded-lg ${
              mode === 'move' ? 'bg-white dark:bg-[#1B1D26] shadow-sm' : 'text-[#6E7080]'
            }`}
          >
            Move File
          </button>
          <button
            onClick={() => setMode('copy')}
            className={`py-1.5 rounded-lg ${
              mode === 'copy' ? 'bg-white dark:bg-[#1B1D26] shadow-sm' : 'text-[#6E7080]'
            }`}
          >
            Copy File
          </button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newFolder.trim()) return;
            const created = await createFolder(newFolder);
            setNewFolder('');
            await handleAction(created.id);
          }}
          className="flex gap-2 mb-4"
        >
          <input
            value={newFolder}
            onChange={(e) => setNewFolder(e.target.value)}
            placeholder="Create new folder..."
            className="flex-1 h-10 px-3 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-xs outline-none"
          />
          <button
            type="submit"
            className="h-10 px-3.5 rounded-xl bg-[#5145E5] text-white text-xs font-semibold"
          >
            Create
          </button>
        </form>

        <div className="space-y-2 max-h-60 overflow-y-auto">
          {folders.map((fl) => (
            <button
              key={fl.id}
              onClick={() => handleAction(fl.id)}
              className="w-full p-3 rounded-xl border border-black/8 dark:border-white/8 hover:border-[#5145E5] flex items-center gap-2.5 text-left text-sm font-medium"
            >
              <Folder className="w-4 h-4 text-[#5145E5]" />
              {fl.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export const ConfirmModal: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  danger = true,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="max-w-md w-full max-h-[88dvh] overflow-y-auto bg-white dark:bg-[#1B1D26] rounded-2xl border border-black/10 dark:border-white/10 p-4 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-lg font-bold">{title}</h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs sm:text-sm text-[#6E7080] dark:text-[#A8AAB8] leading-relaxed">
          {description}
        </p>
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[38px] px-4 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[38px] px-4 py-2 rounded-xl text-white text-xs font-semibold ${
              danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-[#5145E5] hover:bg-[#4338CA]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export const ToastStack: React.FC = () => {
  const { toasts } = usePlayer();
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom))] md:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,26rem)] flex flex-col items-center gap-2 pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`px-4 py-2.5 rounded-xl text-xs font-semibold shadow-xl border text-center max-w-full ${
            t.tone === 'error'
              ? 'bg-rose-600 text-white border-rose-500'
              : t.tone === 'success'
                ? 'bg-[#5145E5] text-white border-[#766AF2]'
                : 'bg-[#1B1D26] text-white border-white/15'
          }`}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
};
