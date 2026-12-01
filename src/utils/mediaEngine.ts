import { SubtitleTrack, VideoItem } from '../types/vdplayer';
import { AUDIO_EXTENSIONS, detectExtensionFromName, isAudioMedia } from './formatters';
import { parseSubtitleContent } from './subtitleParser';

export interface ExtractedVideoMeta {
  duration: number;
  width: number;
  height: number;
  thumbnailDataUrl: string;
  bitrateKbps?: number;
}

export function extractVideoMetadataAndThumbnail(
  fileOrBlob: Blob,
  titleHint: string
): Promise<ExtractedVideoMeta> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(fileOrBlob);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    let resolved = false;
    const finish = (meta: ExtractedVideoMeta) => {
      if (resolved) return;
      resolved = true;
      URL.revokeObjectURL(objectUrl);
      video.removeAttribute('src');
      video.load();
      resolve(meta);
    };

    const timeoutId = window.setTimeout(() => {
      finish({
        duration: Number.isFinite(video.duration) ? video.duration : 0,
        width: video.videoWidth || 1280,
        height: video.videoHeight || 720,
        thumbnailDataUrl: createFallbackThumbnail(titleHint),
      });
    }, 6500);

    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const seekTarget = duration > 1 ? Math.min(duration * 0.18, 4) : 0.1;
      video.currentTime = seekTarget;
    };

    video.onseeked = () => {
      window.clearTimeout(timeoutId);
      const width = video.videoWidth || 1280;
      const height = video.videoHeight || 720;
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      let thumbnailDataUrl = '';

      try {
        const canvas = document.createElement('canvas');
        const targetW = 480;
        const targetH = Math.max(180, Math.round((height / width) * targetW)) || 270;
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, targetW, targetH);
          thumbnailDataUrl = canvas.toDataURL('image/jpeg', 0.82);
        }
      } catch {
        thumbnailDataUrl = createFallbackThumbnail(titleHint);
      }

      const bitrateKbps =
        duration > 0 ? Math.round((fileOrBlob.size * 8) / (duration * 1000)) : undefined;

      finish({
        duration,
        width,
        height,
        thumbnailDataUrl: thumbnailDataUrl || createFallbackThumbnail(titleHint),
        bitrateKbps,
      });
    };

    video.onerror = () => {
      window.clearTimeout(timeoutId);
      finish({
        duration: 0,
        width: 0,
        height: 0,
        thumbnailDataUrl: createFallbackThumbnail(titleHint),
      });
    };

    video.src = objectUrl;
  });
}

export function createFallbackThumbnail(title: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 270;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const grad = ctx.createLinearGradient(0, 0, 480, 270);
  grad.addColorStop(0, '#1B1D26');
  grad.addColorStop(1, '#5145E5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 480, 270);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '600 20px sans-serif';
  ctx.fillText(title.slice(0, 28), 28, 226);
  return canvas.toDataURL('image/jpeg', 0.8);
}

export function parseAudioTitleAndArtist(fileName: string): { title: string; artist?: string } {
  const base = fileName.replace(/\.[^/.]+$/, '').replace(/_/g, ' ').trim();
  const sepIdx = base.indexOf(' - ');
  if (sepIdx > 0 && sepIdx < base.length - 3) {
    const artist = base.slice(0, sepIdx).trim();
    const title = base.slice(sepIdx + 3).trim();
    if (artist && title) {
      return { title, artist };
    }
  }
  return { title: base.replace(/[-]+/g, ' ').trim() || fileName };
}

export function createAudioFallbackCover(title: string, artist?: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const palette = [
    ['#132A22', '#22C55E'],
    ['#181E2E', '#38BDF8'],
    ['#1D1A2F', '#8B5CF6'],
    ['#261B23', '#EC4899'],
    ['#231F16', '#F59E0B'],
  ];
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  const [c1, c2] = palette[Math.abs(hash) % palette.length];

  const grad = ctx.createLinearGradient(0, 0, 360, 360);
  grad.addColorStop(0, '#141416');
  grad.addColorStop(0.55, c1);
  grad.addColorStop(1, c2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 360, 360);

  // Studio vinyl ring motif
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(180, 150, 74, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(180, 150, 44, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.beginPath();
  ctx.arc(180, 150, 16, 0, Math.PI * 2);
  ctx.fill();

  // Equalizer wave bars
  for (let i = 0; i < 12; i++) {
    const h = 10 + ((Math.abs(hash + i * 17) % 5) + 1) * 7;
    ctx.fillStyle = i % 3 === 0 ? '#22C55E' : 'rgba(255,255,255,0.55)';
    ctx.fillRect(102 + i * 13, 272 - h, 7, h);
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 22px sans-serif';
  ctx.fillText(title.slice(0, 22), 28, 316);
  if (artist) {
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '500 15px sans-serif';
    ctx.fillText(artist.slice(0, 28), 28, 340);
  }
  return canvas.toDataURL('image/jpeg', 0.84);
}

export async function extractAudioMetadataAndCover(
  fileOrBlob: Blob,
  titleHint: string
): Promise<ExtractedVideoMeta & { artist?: string }> {
  const parsed = parseAudioTitleAndArtist(titleHint);
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(fileOrBlob);
    const audio = document.createElement('audio');
    audio.preload = 'metadata';

    let resolved = false;
    const finish = (duration: number) => {
      if (resolved) return;
      resolved = true;
      URL.revokeObjectURL(objectUrl);
      audio.removeAttribute('src');
      audio.load();
      const bitrateKbps =
        duration > 0 ? Math.round((fileOrBlob.size * 8) / (duration * 1000)) : undefined;
      resolve({
        duration,
        width: 0,
        height: 0,
        thumbnailDataUrl: createAudioFallbackCover(parsed.title, parsed.artist),
        bitrateKbps,
        artist: parsed.artist,
      });
    };

    const timeoutId = window.setTimeout(() => {
      finish(Number.isFinite(audio.duration) ? audio.duration : 0);
    }, 4500);

    audio.onloadedmetadata = () => {
      window.clearTimeout(timeoutId);
      finish(Number.isFinite(audio.duration) ? audio.duration : 0);
    };

    audio.onerror = () => {
      window.clearTimeout(timeoutId);
      finish(0);
    };

    audio.src = objectUrl;
  });
}

// Synthesizes a real playable WebM video clip with moving visuals + stereo harmonic audio
async function synthesizePlayableClip(opts: {
  title: string;
  subtitle: string;
  accentHex: string;
  secondaryHex: string;
  width: number;
  height: number;
  durationSec: number;
  baseFreq: number;
}): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = opts.width;
  canvas.height = opts.height;
  const ctx = canvas.getContext('2d')!;

  // Synthesize gentle ambient audio track
  let audioStream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  try {
    const AudioContextClass =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new AudioContextClass();
    const dest = audioCtx.createMediaStreamDestination();
    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.value = opts.baseFreq;
    osc2.frequency.value = opts.baseFreq * 1.5;
    gain.gain.value = 0.08;
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(dest);
    osc1.start();
    osc2.start();
    audioStream = dest.stream;
  } catch {
    audioStream = null;
  }

  const canvasStream = canvas.captureStream(24);
  const combinedTracks = [
    ...canvasStream.getVideoTracks(),
    ...(audioStream ? audioStream.getAudioTracks() : []),
  ];
  const combinedStream = new MediaStream(combinedTracks);

  const mimeCandidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const selectedMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';

  return new Promise<Blob>((resolve) => {
    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(combinedStream, {
      mimeType: selectedMime,
      videoBitsPerSecond: 1_200_000,
    });

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    recorder.onstop = () => {
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
      combinedStream.getTracks().forEach((t) => t.stop());
      resolve(new Blob(chunks, { type: 'video/webm' }));
    };

    const startTime = performance.now();
    const totalMs = opts.durationSec * 1000;

    const renderFrame = () => {
      const elapsed = performance.now() - startTime;
      const t = elapsed / 1000;

      // Deep dark studio backdrop
      const bg = ctx.createLinearGradient(0, 0, opts.width, opts.height);
      bg.addColorStop(0, '#0D0E14');
      bg.addColorStop(1, '#181A26');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, opts.width, opts.height);

      // Animated geometric light field
      for (let i = 0; i < 6; i++) {
        const angle = t * 0.45 + i * 1.04;
        const cx = opts.width * 0.5 + Math.cos(angle) * (opts.width * 0.22);
        const cy = opts.height * 0.5 + Math.sin(angle * 1.2) * (opts.height * 0.18);
        const r = opts.width * (0.12 + 0.03 * Math.sin(t + i));
        const rad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
        rad.addColorStop(0, i % 2 === 0 ? `${opts.accentHex}88` : `${opts.secondaryHex}66`);
        rad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Precision horizon grid lines
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      for (let x = 0; x < opts.width; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, opts.height);
        ctx.stroke();
      }

      // Dynamic waveform bars at bottom
      const barCount = 36;
      const barW = (opts.width * 0.7) / barCount;
      const startX = opts.width * 0.15;
      for (let b = 0; b < barCount; b++) {
        const h = 14 + Math.abs(Math.sin(t * 3.2 + b * 0.35)) * 52;
        ctx.fillStyle = b % 3 === 0 ? opts.accentHex : 'rgba(255,255,255,0.35)';
        ctx.fillRect(startX + b * barW, opts.height * 0.78 - h, barW - 4, h);
      }

      // Clean typography inside frame
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${Math.round(opts.width * 0.038)}px sans-serif`;
      ctx.fillText(opts.title, opts.width * 0.08, opts.height * 0.42);

      ctx.fillStyle = '#A8AAB8';
      ctx.font = `400 ${Math.round(opts.width * 0.019)}px sans-serif`;
      ctx.fillText(opts.subtitle, opts.width * 0.08, opts.height * 0.49);

      // Live frame timecode
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `600 ${Math.round(opts.width * 0.017)}px monospace`;
      ctx.fillText(
        `TC 00:00:${Math.floor(t).toString().padStart(2, '0')}:${Math.floor((t % 1) * 24)
          .toString()
          .padStart(2, '0')}`,
        opts.width * 0.08,
        opts.height * 0.88
      );

      if (elapsed < totalMs) {
        requestAnimationFrame(renderFrame);
      } else {
        if (recorder.state !== 'inactive') recorder.stop();
      }
    };

    recorder.start(250);
    requestAnimationFrame(renderFrame);
  });
}

export async function generateStarterSampleVideos(
  onProgress?: (label: string, current: number, total: number) => void
): Promise<{
  items: Array<{ video: VideoItem; blob: Blob; subtitles: SubtitleTrack[] }>;
}> {
  const specs = [
    {
      id: 'sample-aurora-1080p',
      title: 'Aurora Motion Reel — 1080p',
      subtitle: 'VD Player Studio Calibration & Stereo Reference',
      fileName: 'aurora_motion_reel_1080p.webm',
      folderId: 'folder-camera',
      folderName: 'Studio Reels',
      width: 1280,
      height: 720,
      durationSec: 6,
      accentHex: '#5145E5',
      secondaryHex: '#766AF2',
      baseFreq: 220,
      srtEn: `1\n00:00:00,300 --> 00:00:02,800\nWelcome to VD Player HD Playback Engine.\n\n2\n00:00:03,000 --> 00:00:05,800\nTest 5-band Equalizer, Speed Control, and Subtitle Sync.`,
      srtEs: `1\n00:00:00,300 --> 00:00:02,800\nBienvenido al motor de reproducción HD de VD Player.\n\n2\n00:00:03,000 --> 00:00:05,800\nPrueba el ecualizador de 5 bandas y los subtítulos.`,
    },
    {
      id: 'sample-acoustic-session',
      title: 'Acoustic Harmonics Test',
      subtitle: 'Web Audio 5-Band EQ & Balance Sweep',
      fileName: 'acoustic_harmonics_test.webm',
      folderId: 'folder-downloads',
      folderName: 'Downloads',
      width: 1280,
      height: 720,
      durationSec: 5,
      accentHex: '#766AF2',
      secondaryHex: '#38BDF8',
      baseFreq: 293.66,
      srtEn: `1\n00:00:00,200 --> 00:00:02,400\nStereo harmonic tone generated at 293.66 Hz.\n\n2\n00:00:02,500 --> 00:00:04,900\nOpen Audio EQ to shape Bass, Vocal, and Treble bands.`,
      srtEs: `1\n00:00:00,200 --> 00:00:02,400\nTono armónico estéreo generado a 293.66 Hz.\n\n2\n00:00:02,500 --> 00:00:04,900\nAbre el ecualizador para ajustar graves y agudos.`,
    },
    {
      id: 'sample-cinema-aspect',
      title: 'Anamorphic Aspect Calibration',
      subtitle: '16:9 · 21:9 · Fill & Fit Aspect Verification',
      fileName: 'anamorphic_aspect_calibration.webm',
      folderId: 'folder-movies',
      folderName: 'Cinema Clips',
      width: 1280,
      height: 720,
      durationSec: 5,
      accentHex: '#5145E5',
      secondaryHex: '#A855F7',
      baseFreq: 196,
      srtEn: `1\n00:00:00,400 --> 00:00:02,500\nSwitch Aspect Ratio between Fit, Fill, 16:9, and 21:9.\n\n2\n00:00:02,600 --> 00:00:04,800\nUse A-B Repeat or Bookmarks to mark any segment.`,
      srtEs: `1\n00:00:00,400 --> 00:00:02,500\nCambia la relación de aspecto entre Ajustar, Llenar y 21:9.\n\n2\n00:00:02,600 --> 00:00:04,800\nUsa Repetición A-B o Marcadores para guardar escenas.`,
    },
  ];

  const results: Array<{ video: VideoItem; blob: Blob; subtitles: SubtitleTrack[] }> = [];

  for (let i = 0; i < specs.length; i++) {
    const s = specs[i];
    onProgress?.(s.fileName, i + 1, specs.length);
    const blob = await synthesizePlayableClip({
      title: s.title,
      subtitle: s.subtitle,
      accentHex: s.accentHex,
      secondaryHex: s.secondaryHex,
      width: s.width,
      height: s.height,
      durationSec: s.durationSec,
      baseFreq: s.baseFreq,
    });

    const meta = await extractVideoMetadataAndThumbnail(blob, s.title);
    const now = Date.now() - i * 3600_000;

    const video: VideoItem = {
      id: s.id,
      title: s.title,
      fileName: s.fileName,
      extension: 'WEBM',
      mimeType: blob.type || 'video/webm',
      sizeBytes: blob.size,
      duration: meta.duration > 0 ? meta.duration : s.durationSec,
      width: meta.width || s.width,
      height: meta.height || s.height,
      fps: 24,
      bitrateKbps: meta.bitrateKbps || 1200,
      videoCodec: 'VP8 / VP9',
      audioCodec: 'Opus Stereo',
      audioChannels: 2,
      folderId: s.folderId,
      folderName: s.folderName,
      thumbnailDataUrl: meta.thumbnailDataUrl,
      createdAt: now,
      modifiedAt: now,
      playbackPosition: 0,
      playCount: i === 0 ? 2 : 0,
      isFavorite: i === 0,
      isSample: true,
      sourceType: 'sample',
    };

    const enParsed = parseSubtitleContent(s.srtEn, `${s.id}_en.srt`);
    const esParsed = parseSubtitleContent(s.srtEs, `${s.id}_es.srt`);
    const subtitles: SubtitleTrack[] = [
      {
        id: `${s.id}-sub-en`,
        videoId: s.id,
        label: 'English (SRT)',
        language: 'en',
        format: enParsed.format,
        cues: enParsed.cues,
      },
      {
        id: `${s.id}-sub-es`,
        videoId: s.id,
        label: 'Español (SRT)',
        language: 'es',
        format: esParsed.format,
        cues: esParsed.cues,
      },
    ];

    results.push({ video, blob, subtitles });
  }

  return { items: results };
}

export async function createVideoItemFromFile(
  file: File,
  folderId: string,
  folderName: string,
  deviceMeta?: { deviceId: string; deviceName: string }
): Promise<VideoItem> {
  const ext = detectExtensionFromName(file.name);
  const isAudio =
    isAudioMedia({ mimeType: file.type, extension: ext, fileName: file.name }) ||
    AUDIO_EXTENSIONS.has(ext.toLowerCase());

  if (isAudio) {
    const parsed = parseAudioTitleAndArtist(file.name);
    const meta = await extractAudioMetadataAndCover(file, file.name);
    return {
      id: `aud-${crypto.randomUUID()}`,
      title: parsed.title || file.name,
      fileName: file.name,
      extension: ext,
      mimeType: file.type || `audio/${ext.toLowerCase() === 'mp3' ? 'mpeg' : ext.toLowerCase()}`,
      sizeBytes: file.size,
      duration: meta.duration,
      width: 0,
      height: 0,
      bitrateKbps: meta.bitrateKbps,
      videoCodec: 'Audio Track',
      audioCodec: ext === 'MP3' ? 'MP3 Stereo' : ext === 'FLAC' ? 'FLAC Lossless' : `${ext} Stereo`,
      audioChannels: 2,
      folderId,
      folderName,
      thumbnailDataUrl: meta.thumbnailDataUrl,
      createdAt: file.lastModified || Date.now(),
      modifiedAt: file.lastModified || Date.now(),
      playbackPosition: 0,
      playCount: 0,
      isFavorite: false,
      sourceType: 'local',
      deviceId: deviceMeta?.deviceId,
      deviceName: deviceMeta?.deviceName,
      mediaType: 'audio',
      artist: parsed.artist,
    };
  }

  const meta = await extractVideoMetadataAndThumbnail(file, file.name);
  const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
  return {
    id: `vid-${crypto.randomUUID()}`,
    title: cleanTitle || file.name,
    fileName: file.name,
    extension: ext,
    mimeType: file.type || `video/${ext.toLowerCase()}`,
    sizeBytes: file.size,
    duration: meta.duration,
    width: meta.width,
    height: meta.height,
    bitrateKbps: meta.bitrateKbps,
    videoCodec: ext === 'WEBM' ? 'VP8/VP9/AV1' : 'H.264 / HEVC',
    audioCodec: ext === 'WEBM' ? 'Opus / Vorbis' : 'AAC Stereo',
    audioChannels: 2,
    folderId,
    folderName,
    thumbnailDataUrl: meta.thumbnailDataUrl,
    createdAt: file.lastModified || Date.now(),
    modifiedAt: file.lastModified || Date.now(),
    playbackPosition: 0,
    playCount: 0,
    isFavorite: false,
    sourceType: 'local',
    deviceId: deviceMeta?.deviceId,
    deviceName: deviceMeta?.deviceName,
    mediaType: 'video',
  };
}

// Real Video-to-Audio WAV Extractor
export async function extractAudioWavFromBlob(blob: Blob): Promise<Blob> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioContextClass =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioContextClass();
  try {
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const numChannels = Math.min(2, audioBuffer.numberOfChannels);
    const sampleRate = audioBuffer.sampleRate;
    const length = audioBuffer.length;
    const bytesPerSample = 2;
    const blockAlign = numChannels * bytesPerSample;
    const dataSize = length * blockAlign;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    const writeString = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeString(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true);
    writeString(36, 'data');
    view.setUint32(40, dataSize, true);

    const channels: Float32Array[] = [];
    for (let c = 0; c < numChannels; c++) {
      channels.push(audioBuffer.getChannelData(c));
    }

    let offset = 44;
    for (let i = 0; i < length; i++) {
      for (let c = 0; c < numChannels; c++) {
        const sample = Math.max(-1, Math.min(1, channels[c][i]));
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        offset += 2;
      }
    }

    return new Blob([buffer], { type: 'audio/wav' });
  } finally {
    await ctx.close();
  }
}
