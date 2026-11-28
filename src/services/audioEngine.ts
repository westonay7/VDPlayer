import { EqPresetName, EqualizerState } from '../types/vdplayer';

export const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000] as const;
export const EQ_LABELS = ['60 Hz', '230 Hz', '910 Hz', '3.6 kHz', '14 kHz'] as const;

export const EQ_PRESETS: Record<EqPresetName, [number, number, number, number, number]> = {
  Normal: [0, 0, 0, 0, 0],
  Classical: [4, 2, -1, 3, 4],
  Dance: [5, 3, 1, 3, 4],
  Flat: [0, 0, 0, 0, 0],
  'Hip-Hop': [6, 4, 0, 2, 3],
  Jazz: [3, 2, -2, 2, 4],
  Pop: [-1, 3, 4, 3, -1],
  Rock: [5, 2, -2, 3, 5],
  'Bass Boost': [8, 5, 1, 0, 0],
  Vocal: [-2, -1, 5, 4, 1],
};

class WebAudioEqualizerEngine {
  private ctx: AudioContext | null = null;
  private sourceMap = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  private currentEl: HTMLMediaElement | null = null;
  private filters: BiquadFilterNode[] = [];
  private bassNode: BiquadFilterNode | null = null;
  private trebleNode: BiquadFilterNode | null = null;
  private pannerNode: StereoPannerNode | null = null;
  private gainNode: GainNode | null = null;
  private analyserNode: AnalyserNode | null = null;

  public attach(mediaEl: HTMLMediaElement, state: EqualizerState): boolean {
    try {
      if (!this.ctx) {
        const AudioContextClass =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AudioContextClass();

        this.filters = EQ_FREQUENCIES.map((freq, idx) => {
          const filter = this.ctx!.createBiquadFilter();
          filter.type =
            idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
          filter.frequency.value = freq;
          filter.Q.value = 1.1;
          filter.gain.value = 0;
          return filter;
        });

        this.bassNode = this.ctx.createBiquadFilter();
        this.bassNode.type = 'lowshelf';
        this.bassNode.frequency.value = 110;

        this.trebleNode = this.ctx.createBiquadFilter();
        this.trebleNode.type = 'highshelf';
        this.trebleNode.frequency.value = 8000;

        this.pannerNode = this.ctx.createStereoPanner();
        this.gainNode = this.ctx.createGain();
        this.analyserNode = this.ctx.createAnalyser();
        this.analyserNode.fftSize = 64;

        // Chain: filters -> bass -> treble -> panner -> gain -> analyser -> destination
        for (let i = 0; i < this.filters.length - 1; i++) {
          this.filters[i].connect(this.filters[i + 1]);
        }
        this.filters[this.filters.length - 1].connect(this.bassNode);
        this.bassNode.connect(this.trebleNode);
        this.trebleNode.connect(this.pannerNode);
        this.pannerNode.connect(this.gainNode);
        this.gainNode.connect(this.analyserNode);
        this.analyserNode.connect(this.ctx.destination);
      }

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }

      if (this.currentEl !== mediaEl) {
        let source = this.sourceMap.get(mediaEl);
        if (!source) {
          source = this.ctx.createMediaElementSource(mediaEl);
          this.sourceMap.set(mediaEl, source);
        }
        try {
          source.disconnect();
        } catch {
          // ignore
        }
        source.connect(this.filters[0]);
        this.currentEl = mediaEl;
      }

      this.applyState(state);
      return true;
    } catch {
      return false;
    }
  }

  public resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public applyState(state: EqualizerState): void {
    if (!this.ctx || this.filters.length === 0) return;
    const now = this.ctx.currentTime;

    this.filters.forEach((filter, idx) => {
      const target = state.enabled ? state.bands[idx] : 0;
      filter.gain.setTargetAtTime(target, now, 0.02);
    });

    if (this.bassNode) {
      this.bassNode.gain.setTargetAtTime(state.enabled ? state.bassBoost : 0, now, 0.02);
    }
    if (this.trebleNode) {
      this.trebleNode.gain.setTargetAtTime(state.enabled ? state.trebleBoost : 0, now, 0.02);
    }
    if (this.pannerNode) {
      this.pannerNode.pan.setTargetAtTime(state.balance, now, 0.02);
    }
    if (this.gainNode) {
      this.gainNode.gain.setTargetAtTime(state.volumeBoost, now, 0.02);
    }
  }

  public getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyserNode) return false;
    this.analyserNode.getByteFrequencyData(target);
    return true;
  }
}

export const audioEngine = new WebAudioEqualizerEngine();
