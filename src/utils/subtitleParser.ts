import { SubtitleCue } from '../types/vdplayer';

function parseTimestamp(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  const parts = cleaned.split(':');
  if (parts.length === 3) {
    const h = parseFloat(parts[0]) || 0;
    const m = parseFloat(parts[1]) || 0;
    const s = parseFloat(parts[2]) || 0;
    return h * 3600 + m * 60 + s;
  }
  if (parts.length === 2) {
    const m = parseFloat(parts[0]) || 0;
    const s = parseFloat(parts[1]) || 0;
    return m * 60 + s;
  }
  return parseFloat(cleaned) || 0;
}

export function parseSubtitleContent(
  content: string,
  fileName: string
): { format: 'SRT' | 'VTT' | 'ASS' | 'SSA' | 'SUB'; cues: SubtitleCue[] } {
  const ext = fileName.split('.').pop()?.toUpperCase() || 'SRT';
  const normalized = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();

  if (ext === 'ASS' || ext === 'SSA') {
    const cues: SubtitleCue[] = [];
    const lines = normalized.split('\n');
    let idx = 0;
    for (const line of lines) {
      if (line.startsWith('Dialogue:')) {
        const body = line.slice('Dialogue:'.length).trim();
        const parts = body.split(',');
        if (parts.length >= 10) {
          const start = parseTimestamp(parts[1]);
          const end = parseTimestamp(parts[2]);
          const rawText = parts.slice(9).join(',');
          const text = rawText
            .replace(/\{[^}]*\}/g, '')
            .replace(/\\N/g, '\n')
            .replace(/\\n/g, '\n')
            .trim();
          if (text) {
            cues.push({ id: `cue-${idx++}`, start, end, text });
          }
        }
      }
    }
    return { format: ext === 'SSA' ? 'SSA' : 'ASS', cues };
  }

  if (ext === 'SUB') {
    const cues: SubtitleCue[] = [];
    const lines = normalized.split('\n');
    const fps = 25;
    let idx = 0;
    for (const line of lines) {
      const match = line.match(/^\{(\d+)\}\{(\d+)\}(.+)$/);
      if (match) {
        const start = parseInt(match[1], 10) / fps;
        const end = parseInt(match[2], 10) / fps;
        const text = match[3].replace(/\|/g, '\n').trim();
        cues.push({ id: `cue-${idx++}`, start, end, text });
      }
    }
    return { format: 'SUB', cues };
  }

  // SRT & WebVTT
  const isVtt = ext === 'VTT' || normalized.startsWith('WEBVTT');
  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];
  let idx = 0;

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    if (lines[0].startsWith('WEBVTT') || lines[0].startsWith('NOTE')) continue;

    const arrowIndex = lines.findIndex((l) => l.includes('-->'));
    if (arrowIndex === -1) continue;

    const timeLine = lines[arrowIndex];
    const [startRaw, endRaw] = timeLine.split('-->').map((s) => s.trim().split(' ')[0]);
    const start = parseTimestamp(startRaw);
    const end = parseTimestamp(endRaw);
    const text = lines
      .slice(arrowIndex + 1)
      .join('\n')
      .replace(/<[^>]+>/g, '')
      .trim();

    if (text && Number.isFinite(start) && Number.isFinite(end)) {
      cues.push({ id: `cue-${idx++}`, start, end, text });
    }
  }

  return { format: isVtt ? 'VTT' : 'SRT', cues };
}

export function serializeToSrt(cues: SubtitleCue[]): string {
  const fmt = (sec: number) => {
    const s = Math.max(0, sec);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const secs = Math.floor(s % 60);
    const ms = Math.floor((s - Math.floor(s)) * 1000);
    const pad = (n: number, len = 2) => n.toString().padStart(len, '0');
    return `${pad(h)}:${pad(m)}:${pad(secs)},${pad(ms, 3)}`;
  };
  return cues
    .map((cue, i) => `${i + 1}\n${fmt(cue.start)} --> ${fmt(cue.end)}\n${cue.text}`)
    .join('\n\n');
}
