import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ListPlus,
  ListVideo,
  Pencil,
  Play,
  Plus,
  Shuffle,
  Trash2,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { formatDuration } from '../utils/formatters';

export const PlaylistsView: React.FC = () => {
  const {
    playlists,
    videos,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addVideosToPlaylist,
    removeVideoFromPlaylist,
    reorderPlaylistVideo,
    playVideo,
  } = usePlayer();

  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [addingVideosModal, setAddingVideosModal] = useState(false);

  const activePlaylist = playlists.find((p) => p.id === activePlaylistId) || null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const pl = await createPlaylist(newName);
    setNewName('');
    setCreating(false);
    setActivePlaylistId(pl.id);
  };

  if (activePlaylist) {
    const playlistVideos = activePlaylist.videoIds
      .map((id) => videos.find((v) => v.id === id))
      .filter((v): v is NonNullable<typeof v> => Boolean(v));

    const handleShufflePlay = () => {
      if (playlistVideos.length === 0) return;
      const shuffled = [...playlistVideos].sort(() => Math.random() - 0.5);
      playVideo(shuffled[0], shuffled, true);
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setActivePlaylistId(null)}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 flex items-center justify-center"
              aria-label="Back to playlists"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="font-display text-2xl font-bold">{activePlaylist.name}</h1>
              <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums">
                {playlistVideos.length} item{playlistVideos.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {playlistVideos.length > 0 && (
              <>
                <button
                  onClick={() => playVideo(playlistVideos[0], playlistVideos, true)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#5145E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5 fill-white" /> Play All
                </button>
                <button
                  onClick={handleShufflePlay}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Shuffle className="w-3.5 h-3.5" /> Shuffle
                </button>
              </>
            )}
            <button
              onClick={() => setAddingVideosModal(true)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Select from Library
            </button>
          </div>
        </div>

        {playlistVideos.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 p-10 text-center">
            <ListVideo className="w-10 h-10 mx-auto text-[#6E7080] mb-3" />
            <h2 className="font-display text-lg font-bold">Playlist is Empty</h2>
            <p className="text-sm text-[#6E7080] dark:text-[#A8AAB8] mt-1">
              Add videos from your library and arrange them in any playback order.
            </p>
            <button
              onClick={() => setAddingVideosModal(true)}
              className="mt-4 px-5 py-2.5 rounded-xl bg-[#5145E5] text-white text-xs font-semibold"
            >
              Select from Library
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {playlistVideos.map((v, idx) => (
              <div
                key={v.id}
                className="p-2.5 sm:p-3 rounded-xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 flex items-center justify-between gap-2 sm:gap-3"
              >
                <button
                  onClick={() => playVideo(v, playlistVideos, true)}
                  className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 text-left"
                >
                  <span className="font-mono-nums text-xs text-[#6E7080] w-5 sm:w-6 text-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="w-16 sm:w-24 aspect-video rounded-lg overflow-hidden bg-[#111218] shrink-0">
                    {v.thumbnailDataUrl && (
                      <img
                        src={v.thumbnailDataUrl}
                        alt={v.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm truncate">{v.title}</p>
                    <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums truncate">
                      {formatDuration(v.duration)} · {v.extension}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                  <button
                    onClick={() => reorderPlaylistVideo(activePlaylist.id, idx, idx - 1)}
                    disabled={idx === 0}
                    aria-label="Move up"
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-30"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => reorderPlaylistVideo(activePlaylist.id, idx, idx + 1)}
                    disabled={idx === playlistVideos.length - 1}
                    aria-label="Move down"
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-30"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => removeVideoFromPlaylist(activePlaylist.id, v.id)}
                    aria-label="Remove from playlist"
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-rose-500/10 text-rose-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {addingVideosModal && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="max-w-lg w-full max-h-[85dvh] flex flex-col bg-white dark:bg-[#1B1D26] rounded-2xl border border-black/10 dark:border-white/10 p-4 sm:p-6">
              <h3 className="font-display text-lg font-bold mb-3">
                Queue Media in {activePlaylist.name}
              </h3>
              <div className="flex-1 overflow-y-auto space-y-2">
                {videos
                  .filter((v) => !activePlaylist.videoIds.includes(v.id))
                  .map((v) => (
                    <button
                      key={v.id}
                      onClick={() => addVideosToPlaylist(activePlaylist.id, [v.id])}
                      className="w-full p-2.5 rounded-xl border border-black/6 dark:border-white/6 hover:border-[#5145E5] flex items-center justify-between text-left"
                    >
                      <span className="text-sm font-medium truncate">{v.title}</span>
                      <Plus className="w-4 h-4 text-[#5145E5] shrink-0" />
                    </button>
                  ))}
              </div>
              <div className="mt-4 flex justify-end">
                <button
                  onClick={() => setAddingVideosModal(false)}
                  className="px-5 py-2 rounded-xl bg-[#5145E5] text-white text-xs font-semibold"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">My Playlists</h1>
          <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mt-0.5">
            Create custom queues with reordering, shuffle, and repeat.
          </p>
        </div>

        <button
          onClick={() => setCreating(true)}
          className="min-h-[40px] px-4 py-2 rounded-xl bg-[#5145E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <ListPlus className="w-4 h-4" />
          New Playlist
        </button>
      </div>

      {creating && (
        <form
          onSubmit={handleCreate}
          className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#1B1D26] border border-[#5145E5] flex flex-wrap items-center gap-2.5 sm:gap-3"
        >
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Playlist name..."
            autoFocus
            className="flex-1 min-w-[180px] w-full sm:w-auto h-10 px-3 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-sm outline-none"
          />
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="h-10 px-3 text-xs text-[#6E7080]"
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

      {playlists.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 p-8 sm:p-10 text-center">
          <ListVideo className="w-10 h-10 mx-auto text-[#6E7080] mb-3" />
          <h2 className="font-display text-lg font-bold">No Playlists Created</h2>
          <p className="text-sm text-[#6E7080] dark:text-[#A8AAB8] mt-1">
            Organize your favorite movies, lectures, or music videos into persistent playlists.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {playlists.map((pl) => {
            const validVids = pl.videoIds
              .map((id) => videos.find((v) => v.id === id))
              .filter((v): v is NonNullable<typeof v> => Boolean(v));
            const firstVid = validVids[0];
            const totalDuration = validVids.reduce((acc, v) => acc + (v.duration || 0), 0);
            return (
              <div
                key={pl.id}
                className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 overflow-hidden flex flex-col"
              >
                <div className="aspect-video bg-[#111218] relative">
                  <button
                    onClick={() => setActivePlaylistId(pl.id)}
                    className="block w-full h-full text-left"
                  >
                    {firstVid?.thumbnailDataUrl ? (
                      <img
                        src={firstVid.thumbnailDataUrl}
                        alt={pl.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <ListVideo className="w-10 h-10 text-white/30" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                    <span className="absolute bottom-2.5 right-3 font-mono-nums text-xs font-semibold text-white">
                      {validVids.length} item{validVids.length === 1 ? '' : 's'} ·{' '}
                      {formatDuration(totalDuration)}
                    </span>
                  </button>
                  {validVids.length > 0 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        playVideo(validVids[0], validVids, true);
                      }}
                      aria-label={`Play ${pl.name}`}
                      className="absolute bottom-2.5 left-3 px-2.5 py-1 rounded-lg bg-[#5145E5] hover:bg-[#4338CA] text-white text-xs font-semibold inline-flex items-center gap-1 shadow-lg"
                    >
                      <Play className="w-3 h-3 fill-white" /> Play
                    </button>
                  )}
                </div>

                <div className="p-4 flex items-center justify-between gap-2">
                  {renamingId === pl.id ? (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        await renamePlaylist(pl.id, draftName);
                        setRenamingId(null);
                      }}
                      className="flex-1 flex gap-2"
                    >
                      <input
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        autoFocus
                        className="w-full px-2 py-1 text-sm rounded-lg bg-[#F7F7FC] dark:bg-[#111218] border border-[#5145E5]"
                      />
                      <button type="submit" className="text-xs font-semibold text-[#5145E5]">
                        Save
                      </button>
                    </form>
                  ) : (
                    <button
                      onClick={() => setActivePlaylistId(pl.id)}
                      className="font-semibold text-base truncate text-left hover:text-[#5145E5]"
                    >
                      {pl.name}
                    </button>
                  )}

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => {
                        setRenamingId(pl.id);
                        setDraftName(pl.name);
                      }}
                      aria-label="Rename playlist"
                      className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-[#6E7080]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => deletePlaylist(pl.id)}
                      aria-label="Delete playlist"
                      className="p-2 rounded-lg hover:bg-rose-500/10 text-rose-500"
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
    </div>
  );
};
