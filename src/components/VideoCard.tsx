import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  FolderInput,
  Heart,
  Info,
  ListPlus,
  Lock,
  MoreVertical,
  Music,
  Pencil,
  Play,
  Share2,
  Trash2,
} from 'lucide-react';
import { VideoItem } from '../types/vdplayer';
import {
  formatBytes,
  formatDuration,
  getResolutionLabel,
  isAudioMedia,
} from '../utils/formatters';
import { usePlayer } from '../context/PlayerContext';

interface VideoCardProps {
  video: VideoItem;
  queue?: VideoItem[];
  layout?: 'grid' | 'list';
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
  onAddToPlaylistClick?: (videoId: string) => void;
  onMoveClick?: (videoId: string) => void;
}

export const VideoCard: React.FC<VideoCardProps> = ({
  video,
  queue,
  layout = 'grid',
  selectable = false,
  selected = false,
  onToggleSelect,
  onAddToPlaylistClick,
  onMoveClick,
}) => {
  const {
    playVideo,
    toggleFavorite,
    renameVideo,
    moveToTrash,
    moveVideoToPrivate,
    vaultConfig,
    vaultUnlocked,
    setInspectedVideo,
    setRoute,
    showToast,
  } = usePlayer();

  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState(video.title);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const progressPct =
    video.duration > 0 && video.playbackPosition > 0
      ? Math.min(100, Math.round((video.playbackPosition / video.duration) * 100))
      : 0;

  const isAudio = isAudioMedia(video);
  const resLabel = getResolutionLabel(video.width, video.height, isAudio ? 'audio' : 'video');

  const handlePrimaryClick = () => {
    if (selectable && onToggleSelect) {
      onToggleSelect(video.id);
    } else {
      playVideo(video, queue);
    }
  };

  const handleShare = async () => {
    setMenuOpen(false);
    if (navigator.share) {
      try {
        await navigator.share({
          title: video.title,
          text: `${video.title} (${resLabel}, ${formatDuration(video.duration)})`,
        });
        return;
      } catch {
        // user cancelled or unsupported
      }
    }
    try {
      await navigator.clipboard.writeText(`${video.title} — ${video.fileName}`);
      showToast('Video details copied to clipboard', 'info');
    } catch {
      showToast('Share is unavailable in this browser context', 'info');
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await renameVideo(video.id, draftTitle);
    setRenaming(false);
  };

  const handleMoveToPrivate = async () => {
    setMenuOpen(false);
    if (!vaultConfig.isConfigured || !vaultUnlocked) {
      showToast('Unlock Private Folder first to encrypt videos', 'info');
      setRoute('private');
      return;
    }
    await moveVideoToPrivate(video.id);
  };

  if (layout === 'list') {
    return (
      <div
        className={`group relative flex items-center gap-3.5 p-3 rounded-xl bg-white dark:bg-[#1B1D26] border transition-colors ${
          selected
            ? 'border-[#5145E5] ring-1 ring-[#5145E5]/30'
            : 'border-black/5 dark:border-white/5 hover:border-black/15 dark:hover:border-white/15'
        }`}
      >
        {selectable && (
          <button
            type="button"
            onClick={() => onToggleSelect?.(video.id)}
            aria-label={`Select ${video.title}`}
            className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${
              selected
                ? 'bg-[#5145E5] border-[#5145E5] text-white'
                : 'border-[#6E7080]/40 bg-transparent'
            }`}
          >
            {selected && <Check className="w-4 h-4" />}
          </button>
        )}

        <button
          type="button"
          onClick={handlePrimaryClick}
          className="relative w-24 sm:w-36 aspect-video rounded-lg overflow-hidden bg-[#111218] shrink-0 text-left"
        >
          {video.thumbnailDataUrl ? (
            <img
              src={video.thumbnailDataUrl}
              alt={video.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-[#1B1D26]">
              {isAudio ? (
                <Music className="w-6 h-6 text-[#22C55E]" />
              ) : (
                <Play className="w-6 h-6 text-white/60" />
              )}
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
          <span className="absolute bottom-1.5 right-1.5 font-mono-nums text-[11px] font-medium text-white">
            {formatDuration(video.duration)}
          </span>
          {progressPct > 0 && (
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/25">
              <div className="h-full bg-[#5145E5]" style={{ width: `${progressPct}%` }} />
            </div>
          )}
        </button>

        <div className="min-w-0 flex-1">
          {renaming ? (
            <form onSubmit={handleRenameSubmit} className="flex items-center gap-2">
              <input
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                autoFocus
                className="w-full max-w-xs px-2.5 py-1 text-sm rounded-lg bg-[#F7F7FC] dark:bg-[#111218] border border-[#5145E5] outline-none"
              />
              <button type="submit" className="text-xs font-semibold text-[#5145E5]">
                Save
              </button>
              <button
                type="button"
                onClick={() => setRenaming(false)}
                className="text-xs text-[#6E7080]"
              >
                Cancel
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={handlePrimaryClick}
              className="block w-full text-left font-medium text-sm text-[#191A23] dark:text-white truncate hover:text-[#5145E5] dark:hover:text-[#766AF2]"
            >
              {video.title}
            </button>
          )}

          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums">
            <span>{resLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{formatBytes(video.sizeBytes)}</span>
            <span aria-hidden="true">·</span>
            <span>{video.extension}</span>
            {isAudio && video.artist && (
              <>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span className="hidden sm:inline font-sans truncate max-w-[140px]">
                  {video.artist}
                </span>
              </>
            )}
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="hidden sm:inline font-sans truncate max-w-[140px]">
              {video.sourceType === 'remote-device' && video.deviceName
                ? `${video.deviceName} · ${video.folderName}`
                : video.folderName}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={() => toggleFavorite(video.id)}
            aria-label={video.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
          >
            <Heart
              className={`w-4 h-4 ${
                video.isFavorite ? 'fill-rose-500 text-rose-500' : 'text-[#6E7080] dark:text-[#A8AAB8]'
              }`}
            />
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="More video options"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-[#6E7080] dark:text-[#A8AAB8]"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {menuOpen && (
            <ActionMenu
              video={video}
              onPlay={() => {
                setMenuOpen(false);
                playVideo(video, queue);
              }}
              onFavorite={() => {
                setMenuOpen(false);
                toggleFavorite(video.id);
              }}
              onPlaylist={() => {
                setMenuOpen(false);
                onAddToPlaylistClick?.(video.id);
              }}
              onInfo={() => {
                setMenuOpen(false);
                setInspectedVideo(video);
              }}
              onRename={() => {
                setMenuOpen(false);
                setDraftTitle(video.title);
                setRenaming(true);
              }}
              onShare={handleShare}
              onMove={() => {
                setMenuOpen(false);
                onMoveClick?.(video.id);
              }}
              onPrivate={handleMoveToPrivate}
              onDelete={() => {
                setMenuOpen(false);
                moveToTrash([video.id]);
              }}
            />
          )}
        </div>
      </div>
    );
  }

  // Grid Card
  return (
    <div
      className={`group relative rounded-2xl bg-white dark:bg-[#1B1D26] border transition-colors ${
        selected
          ? 'border-[#5145E5] ring-2 ring-[#5145E5]/30'
          : 'border-black/5 dark:border-white/5 hover:border-black/15 dark:hover:border-white/15'
      }`}
    >
      <div className="relative aspect-video rounded-t-2xl overflow-hidden bg-[#111218]">
        <button
          type="button"
          onClick={handlePrimaryClick}
          className="w-full h-full block text-left"
          aria-label={`Play ${video.title}`}
        >
          {video.thumbnailDataUrl ? (
            <img
              src={video.thumbnailDataUrl}
              alt={video.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-[#1B1D26]">
              {isAudio ? (
                <Music className="w-8 h-8 text-[#22C55E]" />
              ) : (
                <Play className="w-8 h-8 text-white/50" />
              )}
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            <span className="w-11 h-11 rounded-full bg-[#5145E5]/90 text-white flex items-center justify-center shadow-lg">
              <Play className="w-5 h-5 fill-white ml-0.5" />
            </span>
          </div>
          <span className="absolute bottom-2.5 right-2.5 font-mono-nums text-xs font-semibold text-white">
            {formatDuration(video.duration)}
          </span>
        </button>

        {selectable && (
          <button
            type="button"
            onClick={() => onToggleSelect?.(video.id)}
            aria-label={`Select ${video.title}`}
            className={`absolute top-2.5 left-2.5 w-6 h-6 rounded-md border flex items-center justify-center ${
              selected
                ? 'bg-[#5145E5] border-[#5145E5] text-white'
                : 'border-white/70 bg-black/40 text-transparent'
            }`}
          >
            <Check className="w-4 h-4" />
          </button>
        )}

        {video.isFavorite && (
          <span
            aria-label="Favorite video"
            className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/45 flex items-center justify-center"
          >
            <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
          </span>
        )}

        {progressPct > 0 && (
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/25">
            <div className="h-full bg-[#5145E5]" style={{ width: `${progressPct}%` }} />
          </div>
        )}
      </div>

      <div className="p-3.5 flex items-start justify-between gap-2" ref={menuRef}>
        <div className="min-w-0 flex-1">
          {renaming ? (
            <form onSubmit={handleRenameSubmit} className="flex items-center gap-1.5">
              <input
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setRenaming(false);
                }}
                autoFocus
                className="w-full px-2 py-1 text-xs rounded-lg bg-[#F7F7FC] dark:bg-[#111218] border border-[#5145E5] outline-none"
              />
              <button type="submit" className="text-xs font-semibold text-[#5145E5]">
                OK
              </button>
              <button
                type="button"
                onClick={() => setRenaming(false)}
                className="text-xs text-[#6E7080]"
              >
                Cancel
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={handlePrimaryClick}
              className="block w-full text-left font-semibold text-sm text-[#191A23] dark:text-white truncate hover:text-[#5145E5] dark:hover:text-[#766AF2]"
            >
              {video.title}
            </button>
          )}
          <div className="mt-1 flex items-center gap-1.5 text-xs text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums truncate">
            <span>{resLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{formatBytes(video.sizeBytes)}</span>
            <span aria-hidden="true">·</span>
            <span>{video.extension}</span>
            {video.sourceType === 'remote-device' && video.deviceName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-sans truncate">{video.deviceName}</span>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          aria-label="Video options"
          className="min-h-[40px] min-w-[40px] -mr-1.5 -mt-1 flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-[#6E7080] dark:text-[#A8AAB8] shrink-0"
        >
          <MoreVertical className="w-4 h-4" />
        </button>

        {menuOpen && (
          <ActionMenu
            video={video}
            onPlay={() => {
              setMenuOpen(false);
              playVideo(video, queue);
            }}
            onFavorite={() => {
              setMenuOpen(false);
              toggleFavorite(video.id);
            }}
            onPlaylist={() => {
              setMenuOpen(false);
              onAddToPlaylistClick?.(video.id);
            }}
            onInfo={() => {
              setMenuOpen(false);
              setInspectedVideo(video);
            }}
            onRename={() => {
              setMenuOpen(false);
              setDraftTitle(video.title);
              setRenaming(true);
            }}
            onShare={handleShare}
            onMove={() => {
              setMenuOpen(false);
              onMoveClick?.(video.id);
            }}
            onPrivate={handleMoveToPrivate}
            onDelete={() => {
              setMenuOpen(false);
              moveToTrash([video.id]);
            }}
          />
        )}
      </div>
    </div>
  );
};

interface ActionMenuProps {
  video: VideoItem;
  onPlay: () => void;
  onFavorite: () => void;
  onPlaylist: () => void;
  onInfo: () => void;
  onRename: () => void;
  onShare: () => void;
  onMove: () => void;
  onPrivate: () => void;
  onDelete: () => void;
}

const ActionMenu: React.FC<ActionMenuProps> = ({
  video,
  onPlay,
  onFavorite,
  onPlaylist,
  onInfo,
  onRename,
  onShare,
  onMove,
  onPrivate,
  onDelete,
}) => (
  <div className="absolute right-2 bottom-11 z-30 w-48 rounded-xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 shadow-xl py-1.5 text-xs">
    <button
      onClick={onPlay}
      className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
    >
      <Play className="w-3.5 h-3.5" /> Play Now
    </button>
    <button
      onClick={onFavorite}
      className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
    >
      <Heart className={`w-3.5 h-3.5 ${video.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
      {video.isFavorite ? 'Remove Favorite' : 'Add to Favorites'}
    </button>
    <button
      onClick={onPlaylist}
      className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
    >
      <ListPlus className="w-3.5 h-3.5" /> Add to Playlist
    </button>
    <button
      onClick={onInfo}
      className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
    >
      <Info className="w-3.5 h-3.5" /> Media Information
    </button>
    <button
      onClick={onRename}
      className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
    >
      <Pencil className="w-3.5 h-3.5" /> Rename
    </button>
    <button
      onClick={onMove}
      className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
    >
      <FolderInput className="w-3.5 h-3.5" /> Move to Folder
    </button>
    <button
      onClick={onPrivate}
      className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
    >
      <Lock className="w-3.5 h-3.5" /> Move to Private Folder
    </button>
    <button
      onClick={onShare}
      className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-left"
    >
      <Share2 className="w-3.5 h-3.5" /> Share Details
    </button>
    <div className="my-1 border-t border-black/5 dark:border-white/5" />
    <button
      onClick={onDelete}
      className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 text-left"
    >
      <Trash2 className="w-3.5 h-3.5" /> Move to Trash
    </button>
  </div>
);
