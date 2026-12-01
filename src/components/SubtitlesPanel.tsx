import React, { useRef, useState } from 'react';
import { Captions, Download, Languages, Trash2, Upload, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { SubtitleTrack } from '../types/vdplayer';
import { serializeToSrt } from '../utils/subtitleParser';

export interface EmbeddedSubtitleTrackOption {
  index: number;
  label: string;
  language: string;
  source: 'hls' | 'dash' | 'html5';
}

interface SubtitlesPanelProps {
  videoId: string;
  activeTrackId: string | null;
  onSelectTrack: (trackId: string | null) => void;
  embeddedTracks?: EmbeddedSubtitleTrackOption[];
  activeEmbeddedIndex?: number;
  onSelectEmbeddedTrack?: (index: number) => void;
  onClose: () => void;
}

export const SubtitlesPanel: React.FC<SubtitlesPanelProps> = ({
  videoId,
  activeTrackId,
  onSelectTrack,
  embeddedTracks = [],
  activeEmbeddedIndex = -1,
  onSelectEmbeddedTrack,
  onClose,
}) => {
  const {
    subtitles,
    preferences,
    updatePreferences,
    addSubtitleTrackFromFile,
    saveSubtitleTrack,
    deleteSubtitleTrack,
    showToast,
  } = usePlayer();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [targetLang, setTargetLang] = useState('Spanish');
  const [translating, setTranslating] = useState(false);

  const videoTracks = subtitles.filter((s) => s.videoId === videoId);
  const activeTrack = videoTracks.find((t) => t.id === activeTrackId) || null;
  const hasAnyActiveTrack = Boolean(activeTrackId) || activeEmbeddedIndex >= 0;
  const style = preferences.subtitleStyle;

  const setStyle = (patch: Partial<typeof style>) => {
    updatePreferences({
      subtitleStyle: {
        ...style,
        ...patch,
      },
    });
  };

  const handleImportSubtitle = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const track = await addSubtitleTrackFromFile(videoId, file);
    if (track) {
      onSelectEmbeddedTrack?.(-1);
      onSelectTrack(track.id);
      setStyle({ enabled: true });
    }
    e.target.value = '';
  };

  const handleAiTranslate = async () => {
    if (!activeTrack || activeTrack.cues.length === 0) {
      showToast('Select a loaded external subtitle track first', 'error');
      return;
    }
    setTranslating(true);
    try {
      const resp = await fetch('/api/ai/subtitles/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cues: activeTrack.cues,
          targetLanguage: targetLang,
        }),
      });
      const isJson = resp.headers.get('content-type')?.includes('application/json');
      if (!isJson) {
        showToast('AI subtitle translation requires the backend server', 'error');
        return;
      }
      const data = await resp.json();
      if (!resp.ok) {
        showToast(data.error || 'AI translation unavailable', 'error');
        return;
      }
      const newTrack: SubtitleTrack = {
        id: `sub-${crypto.randomUUID()}`,
        videoId,
        label: `${targetLang} (AI Translated)`,
        language: targetLang.slice(0, 2).toLowerCase(),
        format: activeTrack.format,
        cues: data.cues,
      };
      await saveSubtitleTrack(newTrack);
      onSelectEmbeddedTrack?.(-1);
      onSelectTrack(newTrack.id);
      setStyle({ enabled: true });
      showToast(`Translated subtitle track to ${targetLang}`, 'success');
    } catch {
      showToast('Network error contacting subtitle translation endpoint', 'error');
    } finally {
      setTranslating(false);
    }
  };

  const handleDownloadSrt = () => {
    if (!activeTrack) return;
    const srt = serializeToSrt(activeTrack.cues);
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeTrack.label.replace(/\.[^/.]+$/, '')}.srt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-full max-w-md bg-[#111218]/95 backdrop-blur-xl text-white border border-white/15 rounded-2xl p-4 sm:p-5 shadow-2xl max-h-[74dvh] sm:max-h-[80dvh] overflow-y-auto">
      <input
        ref={fileInputRef}
        type="file"
        accept=".srt,.vtt,.ass,.ssa,.sub,text/vtt,text/plain"
        className="hidden"
        onChange={handleImportSubtitle}
      />

      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <Captions className="w-5 h-5 text-[#766AF2]" />
          <h3 className="font-display text-base font-bold">Subtitle Management</h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setStyle({ enabled: !style.enabled })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold ${
              style.enabled ? 'bg-[#5145E5] text-white' : 'bg-white/10 text-[#A8AAB8]'
            }`}
          >
            {style.enabled ? 'Subtitles On' : 'Off'}
          </button>
          <button
            onClick={onClose}
            aria-label="Close subtitles panel"
            className="p-1.5 rounded-lg hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Track List */}
      <div className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-[#A8AAB8]">Available Tracks</span>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="text-xs font-semibold text-[#766AF2] inline-flex items-center gap-1"
          >
            <Upload className="w-3.5 h-3.5" /> Load .SRT / .VTT / .ASS
          </button>
        </div>

        <div className="space-y-1.5">
          <button
            onClick={() => {
              onSelectTrack(null);
              onSelectEmbeddedTrack?.(-1);
              setStyle({ enabled: false });
            }}
            className={`w-full px-3 py-2 rounded-xl text-xs font-medium text-left ${
              !style.enabled || !hasAnyActiveTrack
                ? 'bg-[#5145E5] text-white'
                : 'bg-[#1B1D26] text-[#A8AAB8]'
            }`}
          >
            Disable Subtitles
          </button>

          {embeddedTracks.map((tr) => (
            <button
              key={`embedded-${tr.source}-${tr.index}`}
              onClick={() => {
                onSelectTrack(null);
                onSelectEmbeddedTrack?.(tr.index);
                setStyle({ enabled: true });
              }}
              className={`w-full px-3 py-2 rounded-xl text-xs font-medium text-left flex items-center justify-between ${
                style.enabled && activeEmbeddedIndex === tr.index
                  ? 'bg-[#5145E5] text-white'
                  : 'bg-[#1B1D26] text-[#A8AAB8]'
              }`}
            >
              <span className="truncate">
                {tr.label} · Embedded ({tr.language.toUpperCase()})
              </span>
              <span className="text-[10px] opacity-75 shrink-0 ml-2">
                {tr.source.toUpperCase()}
              </span>
            </button>
          ))}

          {videoTracks.map((tr) => (
            <div
              key={tr.id}
              className={`px-3 py-2 rounded-xl text-xs flex items-center justify-between ${
                style.enabled && activeTrackId === tr.id && activeEmbeddedIndex < 0
                  ? 'bg-[#5145E5] text-white'
                  : 'bg-[#1B1D26] text-[#A8AAB8]'
              }`}
            >
              <button
                onClick={() => {
                  onSelectEmbeddedTrack?.(-1);
                  onSelectTrack(tr.id);
                  setStyle({ enabled: true });
                }}
                className="flex-1 text-left font-medium truncate"
              >
                {tr.label} · {tr.format} ({tr.cues.length} cues)
              </button>
              <div className="flex items-center gap-1 ml-2 shrink-0">
                {activeTrackId === tr.id && (
                  <button
                    onClick={handleDownloadSrt}
                    title="Export SRT"
                    className="p-1 rounded hover:bg-white/15"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  onClick={async () => {
                    if (activeTrackId === tr.id) onSelectTrack(null);
                    await deleteSubtitleTrack(tr.id);
                    showToast('Subtitle track removed', 'info');
                  }}
                  title="Delete subtitle track"
                  className="p-1 rounded hover:bg-rose-500/20 text-rose-300"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="text-[#A8AAB8]">Preferred Track Language</span>
          <select
            value={style.preferredLanguage}
            onChange={(e) => setStyle({ preferredLanguage: e.target.value })}
            className="h-8 px-2 rounded-lg bg-[#1B1D26] border border-white/10 text-xs"
          >
            <option value="en">English (en)</option>
            <option value="es">Spanish (es)</option>
            <option value="fr">French (fr)</option>
            <option value="de">German (de)</option>
            <option value="ja">Japanese (ja)</option>
            <option value="hi">Hindi (hi)</option>
            <option value="ar">Arabic (ar)</option>
            <option value="pt">Portuguese (pt)</option>
            <option value="ko">Korean (ko)</option>
          </select>
        </div>
      </div>

      {/* Sync Timing */}
      <div className="p-3 rounded-xl bg-[#1B1D26] mb-4">
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="font-semibold text-[#A8AAB8]">Subtitle Sync Offset</span>
          <span className="font-mono-nums text-[#766AF2]">
            {style.syncOffsetSeconds > 0 ? `+${style.syncOffsetSeconds.toFixed(1)}s` : `${style.syncOffsetSeconds.toFixed(1)}s`}
          </span>
        </div>
        <div className="grid grid-cols-5 gap-1.5 text-xs">
          <button
            onClick={() => setStyle({ syncOffsetSeconds: Number((style.syncOffsetSeconds - 0.5).toFixed(1)) })}
            className="py-1.5 rounded-lg bg-white/8 hover:bg-white/15 font-mono-nums"
          >
            -0.5s
          </button>
          <button
            onClick={() => setStyle({ syncOffsetSeconds: Number((style.syncOffsetSeconds - 0.1).toFixed(1)) })}
            className="py-1.5 rounded-lg bg-white/8 hover:bg-white/15 font-mono-nums"
          >
            -0.1s
          </button>
          <button
            onClick={() => setStyle({ syncOffsetSeconds: 0 })}
            className="py-1.5 rounded-lg bg-white/8 hover:bg-white/15 font-semibold"
          >
            Reset
          </button>
          <button
            onClick={() => setStyle({ syncOffsetSeconds: Number((style.syncOffsetSeconds + 0.1).toFixed(1)) })}
            className="py-1.5 rounded-lg bg-white/8 hover:bg-white/15 font-mono-nums"
          >
            +0.1s
          </button>
          <button
            onClick={() => setStyle({ syncOffsetSeconds: Number((style.syncOffsetSeconds + 0.5).toFixed(1)) })}
            className="py-1.5 rounded-lg bg-white/8 hover:bg-white/15 font-mono-nums"
          >
            +0.5s
          </button>
        </div>
      </div>

      {/* Appearance Controls */}
      <div className="space-y-3 text-xs mb-4">
        <div>
          <div className="flex justify-between mb-1">
            <span className="text-[#A8AAB8]">Font Size</span>
            <span className="font-mono-nums">{style.fontSize}px</span>
          </div>
          <input
            type="range"
            min={14}
            max={34}
            step={1}
            value={style.fontSize}
            onChange={(e) => setStyle({ fontSize: Number(e.target.value) })}
            className="w-full accent-[#5145E5]"
          />
        </div>

        <div>
          <div className="flex justify-between mb-1">
            <span className="text-[#A8AAB8]">Background Opacity</span>
            <span className="font-mono-nums">{Math.round(style.bgOpacity * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={0.95}
            step={0.05}
            value={style.bgOpacity}
            onChange={(e) => setStyle({ bgOpacity: Number(e.target.value) })}
            className="w-full accent-[#5145E5]"
          />
        </div>

        <div>
          <div className="flex justify-between mb-1">
            <span className="text-[#A8AAB8]">Vertical Position</span>
            <span className="font-mono-nums">{style.bottomOffset}px</span>
          </div>
          <input
            type="range"
            min={24}
            max={140}
            step={4}
            value={style.bottomOffset}
            onChange={(e) => setStyle({ bottomOffset: Number(e.target.value) })}
            className="w-full accent-[#5145E5]"
          />
        </div>

        <div className="flex items-center justify-between">
          <span className="text-[#A8AAB8]">Text Color</span>
          <div className="flex items-center gap-2">
            {['#FFFFFF', '#FACC15', '#38BDF8', '#4ADE80'].map((hex) => (
              <button
                key={hex}
                onClick={() => setStyle({ textColor: hex })}
                aria-label={`Subtitle text color ${hex}`}
                className={`w-6 h-6 rounded-full border-2 ${
                  style.textColor === hex ? 'border-[#5145E5] scale-110' : 'border-white/20'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Optional AI Subtitle Translation */}
      <div className="p-3 rounded-xl bg-[#1B1D26] border border-white/10">
        <p className="text-xs font-semibold flex items-center gap-1.5 mb-2">
          <Languages className="w-3.5 h-3.5 text-[#766AF2]" />
          Optional AI Subtitle Translation
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value)}
            className="flex-1 min-w-[130px] h-9 px-2.5 rounded-lg bg-[#111218] border border-white/10 text-xs"
          >
            <option value="Spanish">Spanish</option>
            <option value="French">French</option>
            <option value="German">German</option>
            <option value="Japanese">Japanese</option>
            <option value="Hindi">Hindi</option>
            <option value="Arabic">Arabic</option>
            <option value="Portuguese">Portuguese</option>
            <option value="Korean">Korean</option>
          </select>
          <button
            onClick={handleAiTranslate}
            disabled={translating || !activeTrack}
            className="h-9 px-3.5 rounded-lg bg-[#5145E5] text-white text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
          >
            {translating ? 'Translating...' : 'Translate Track'}
          </button>
        </div>
      </div>
    </div>
  );
};
