import React, { useEffect, useRef } from 'react';
import { Headphones, RotateCcw, Volume2, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { EQ_LABELS, EQ_PRESETS, audioEngine } from '../services/audioEngine';
import { EqPresetName } from '../types/vdplayer';

interface EqualizerPanelProps {
  onClose: () => void;
}

export const EqualizerPanel: React.FC<EqualizerPanelProps> = ({ onClose }) => {
  const { preferences, updatePreferences } = usePlayer();
  const eq = preferences.equalizer;
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let raf = 0;
    const buffer = new Uint8Array(32);

    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          const hasData = audioEngine.getFrequencyData(buffer);
          const bars = 24;
          const barW = canvas.width / bars;
          for (let i = 0; i < bars; i++) {
            const val = hasData ? buffer[i] / 255 : 0.08;
            const h = Math.max(4, val * canvas.height);
            ctx.fillStyle = eq.enabled ? '#766AF2' : 'rgba(168,170,184,0.4)';
            ctx.fillRect(i * barW + 2, canvas.height - h, Math.max(3, barW - 4), h);
          }
        }
      }
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [eq.enabled]);

  const setEq = (patch: Partial<typeof eq>) => {
    updatePreferences({
      equalizer: {
        ...eq,
        ...patch,
      },
    });
  };

  const handleBandChange = (idx: number, value: number) => {
    const nextBands: [number, number, number, number, number] = [...eq.bands] as [
      number,
      number,
      number,
      number,
      number,
    ];
    nextBands[idx] = value;
    setEq({ bands: nextBands, preset: 'Normal' });
  };

  const handlePreset = (preset: EqPresetName) => {
    const bands = [...EQ_PRESETS[preset]] as [number, number, number, number, number];
    setEq({ preset, bands, enabled: true });
  };

  return (
    <div className="w-full max-w-md bg-[#111218]/95 backdrop-blur-xl text-white border border-white/15 rounded-2xl p-4 sm:p-5 shadow-2xl max-h-[74dvh] sm:max-h-[80dvh] overflow-y-auto">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <Headphones className="w-5 h-5 text-[#766AF2]" />
          <h3 className="font-display text-base font-bold">Audio & 5-Band Equalizer</h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setEq({ enabled: !eq.enabled })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold ${
              eq.enabled ? 'bg-[#5145E5] text-white' : 'bg-white/10 text-[#A8AAB8]'
            }`}
          >
            {eq.enabled ? 'EQ On' : 'EQ Off'}
          </button>
          <button
            onClick={onClose}
            aria-label="Close equalizer"
            className="p-1.5 rounded-lg hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Live Spectrum */}
      <div className="rounded-xl bg-[#1B1D26] p-3 mb-4 border border-white/5">
        <canvas ref={canvasRef} width={360} height={48} className="w-full h-12 block" />
      </div>

      {/* Presets */}
      <div className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-[#A8AAB8]">Presets</span>
          <button
            onClick={() =>
              setEq({
                enabled: true,
                preset: 'Flat',
                bands: [0, 0, 0, 0, 0],
                bassBoost: 0,
                trebleBoost: 0,
                balance: 0,
                volumeBoost: 1.0,
              })
            }
            className="text-xs text-[#766AF2] inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(EQ_PRESETS) as EqPresetName[]).map((name) => (
            <button
              key={name}
              onClick={() => handlePreset(name)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                eq.preset === name
                  ? 'bg-[#5145E5] text-white'
                  : 'bg-[#1B1D26] text-[#A8AAB8] hover:text-white'
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      {/* 5-Band Sliders */}
      <div className="grid grid-cols-5 gap-1 sm:gap-2 p-2.5 sm:p-3 rounded-xl bg-[#1B1D26] mb-4">
        {EQ_LABELS.map((label, idx) => (
          <div key={label} className="flex flex-col items-center gap-1.5 sm:gap-2">
            <span className="font-mono-nums text-[10px] sm:text-[11px] text-[#766AF2]">
              {eq.bands[idx] > 0 ? `+${eq.bands[idx]}` : eq.bands[idx]}dB
            </span>
            <input
              type="range"
              min={-12}
              max={12}
              step={1}
              value={eq.bands[idx]}
              onChange={(e) => handleBandChange(idx, Number(e.target.value))}
              className="h-20 sm:h-24 w-2 accent-[#5145E5] cursor-pointer"
              style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
              aria-label={`${label} band`}
            />
            <span className="text-[10px] text-[#A8AAB8] whitespace-nowrap">{label}</span>
          </div>
        ))}
      </div>

      {/* Bass / Treble / Balance / Volume Boost */}
      <div className="space-y-3 text-xs">
        <div>
          <div className="flex justify-between mb-1">
            <span className="text-[#A8AAB8]">Bass Enhancement</span>
            <span className="font-mono-nums">+{eq.bassBoost} dB</span>
          </div>
          <input
            type="range"
            min={0}
            max={12}
            step={1}
            value={eq.bassBoost}
            onChange={(e) => setEq({ bassBoost: Number(e.target.value) })}
            className="w-full accent-[#5145E5]"
          />
        </div>

        <div>
          <div className="flex justify-between mb-1">
            <span className="text-[#A8AAB8]">Treble Clarity</span>
            <span className="font-mono-nums">+{eq.trebleBoost} dB</span>
          </div>
          <input
            type="range"
            min={0}
            max={12}
            step={1}
            value={eq.trebleBoost}
            onChange={(e) => setEq({ trebleBoost: Number(e.target.value) })}
            className="w-full accent-[#5145E5]"
          />
        </div>

        <div>
          <div className="flex justify-between mb-1">
            <span className="text-[#A8AAB8]">Left / Right Stereo Balance</span>
            <span className="font-mono-nums">
              {eq.balance === 0 ? 'Center' : eq.balance < 0 ? `L ${Math.abs(Math.round(eq.balance * 100))}%` : `R ${Math.round(eq.balance * 100)}%`}
            </span>
          </div>
          <input
            type="range"
            min={-1}
            max={1}
            step={0.1}
            value={eq.balance}
            onChange={(e) => setEq({ balance: Number(e.target.value) })}
            className="w-full accent-[#5145E5]"
          />
        </div>

        <div>
          <div className="flex justify-between mb-1">
            <span className="text-[#A8AAB8] inline-flex items-center gap-1">
              <Volume2 className="w-3.5 h-3.5" /> Safe Volume Boost
            </span>
            <span className="font-mono-nums">{Math.round(eq.volumeBoost * 100)}%</span>
          </div>
          <input
            type="range"
            min={1}
            max={2}
            step={0.05}
            value={eq.volumeBoost}
            onChange={(e) => setEq({ volumeBoost: Number(e.target.value) })}
            className="w-full accent-[#5145E5]"
          />
        </div>

        <label className="pt-2 flex items-center justify-between cursor-pointer border-t border-white/10">
          <span className="font-semibold">Audio-Only Playback Mode</span>
          <input
            type="checkbox"
            checked={eq.audioOnlyMode}
            onChange={(e) => setEq({ audioOnlyMode: e.target.checked })}
            className="w-4 h-4 accent-[#5145E5]"
          />
        </label>
      </div>
    </div>
  );
};
