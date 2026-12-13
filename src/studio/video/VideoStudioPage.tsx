import { useEffect, useRef, useState } from 'react';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import coreURL from '@ffmpeg/core?url';
import wasmURL from '@ffmpeg/core/wasm?url';
import {
  ArrowDown,
  ArrowUp,
  Clapperboard,
  Download,
  Film,
  Loader2,
  Play,
  Scissors,
  Trash2,
  Upload,
} from 'lucide-react';
import { StudioToolHeader } from '@/studio/StudioShell';

interface Clip {
  id: string;
  file: File;
  name: string;
  url: string;
  duration: number;
  start: number;
  end: number;
  speed: number;
}

const FILTERS: Record<string, string> = {
  none: '',
  gray: 'hue=s=0',
  sepia: 'colorchannelmixer=.393:.769:.189:.349:.686:.168:.272:.534:.131',
  warm: 'colorbalance=rs=.08:gs=.02:bs=-.05',
  cool: 'colorbalance=rs=-.05:bs=.1',
};

const RESOLUTIONS: Record<string, [number, number]> = {
  '1080p': [1920, 1080],
  '720p': [1280, 720],
  '9:16': [1080, 1920],
};

function formatTime(value: number): string {
  if (!Number.isFinite(value)) return '0:00';
  const minutes = Math.floor(value / 60);
  const seconds = Math.floor(value % 60);
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function readDuration(url: string): Promise<number> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => resolve(Number.isFinite(video.duration) ? video.duration : 0);
    video.onerror = () => resolve(0);
    video.src = url;
  });
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export function VideoStudioPage() {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const ffmpegRef = useRef<FFmpeg | null>(null);
  const clipsRef = useRef<Clip[]>([]);
  const [clips, setClips] = useState<Clip[]>([]);
  clipsRef.current = clips;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState('none');
  const [resolution, setResolution] = useState('1080p');
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [engineLog, setEngineLog] = useState('');
  const [status, setStatus] = useState('Importe une ou plusieurs vidéos pour commencer.');
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const selected = clips.find((clip) => clip.id === selectedId) ?? null;

  useEffect(() => {
    return () => {
      ffmpegRef.current?.terminate();
      for (const clip of clipsRef.current) URL.revokeObjectURL(clip.url);
    };
  }, []);

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    const next: Clip[] = [];
    for (const file of Array.from(files)) {
      const url = URL.createObjectURL(file);
      const duration = await readDuration(url);
      next.push({
        id: crypto.randomUUID(),
        file,
        name: file.name,
        url,
        duration: Math.max(0.1, duration),
        start: 0,
        end: Math.max(0.1, duration),
        speed: 1,
      });
    }
    setClips((previous) => [...previous, ...next]);
    if (next[0]) setSelectedId(next[0].id);
    setStatus(`${next.length} clip(s) importé(s).`);
    if (fileRef.current) fileRef.current.value = '';
  };

  const updateClip = (id: string, patch: Partial<Clip>) => {
    setClips((previous) => previous.map((clip) => (clip.id === id ? { ...clip, ...patch } : clip)));
  };

  const moveClip = (id: string, direction: -1 | 1) => {
    setClips((previous) => {
      const index = previous.findIndex((clip) => clip.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= previous.length) return previous;
      const next = [...previous];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const removeClip = (id: string) => {
    setClips((previous) => {
      const clip = previous.find((entry) => entry.id === id);
      if (clip) URL.revokeObjectURL(clip.url);
      return previous.filter((entry) => entry.id !== id);
    });
    if (selectedId === id) setSelectedId(null);
  };

  const loadEngine = async (): Promise<FFmpeg> => {
    if (ffmpegRef.current) return ffmpegRef.current;
    setStatus('Chargement du moteur vidéo (≈ 30 Mo, une seule fois)…');
    const ffmpeg = new FFmpeg();
    ffmpeg.on('progress', ({ progress: value }) => setProgress(Math.max(0, Math.min(1, value))));
    ffmpeg.on('log', ({ message }) => setEngineLog(message));
    await ffmpeg.load({ coreURL, wasmURL });
    ffmpegRef.current = ffmpeg;
    return ffmpeg;
  };

  const exportVideo = async () => {
    if (clips.length === 0 || exporting) return;
    setExporting(true);
    setProgress(0);
    if (outputUrl) URL.revokeObjectURL(outputUrl);
    setOutputUrl(null);
    try {
      const ffmpeg = await loadEngine();
      const [width, height] = RESOLUTIONS[resolution] ?? RESOLUTIONS['1080p'];
      const filterPart = FILTERS[filter] ? `,${FILTERS[filter]}` : '';
      const names: string[] = [];
      for (const [index, clip] of clips.entries()) {
        const input = `input_${index}.${clip.file.name.split('.').pop() || 'mp4'}`;
        const output = `clip_${index}.mp4`;
        await ffmpeg.writeFile(input, new Uint8Array(await clip.file.arrayBuffer()));
        const duration = Math.max(0.1, clip.end - clip.start);
        const videoFilter = `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30${filterPart}${
          clip.speed !== 1 ? `,setpts=PTS/${clip.speed}` : ''
        }`;
        const args = [
          '-y',
          '-ss',
          String(clip.start),
          '-i',
          input,
          '-t',
          String(duration / clip.speed),
          '-vf',
          videoFilter,
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '21',
          '-c:a',
          'aac',
          '-b:a',
          '128k',
        ];
        if (clip.speed !== 1) args.push('-filter:a', `atempo=${clip.speed}`);
        args.push(output);
        await ffmpeg.exec(args);
        names.push(output);
        await ffmpeg.deleteFile(input);
      }
      await ffmpeg.writeFile('concat.txt', names.map((name) => `file '${name}'`).join('\n'));
      await ffmpeg.exec(['-y', '-f', 'concat', '-safe', '0', '-i', 'concat.txt', '-c', 'copy', '-movflags', '+faststart', 'output.mp4']);
      const data = await ffmpeg.readFile('output.mp4');
      const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(data);
      const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      const blob = new Blob([buffer], { type: 'video/mp4' });
      setOutputUrl(URL.createObjectURL(blob));
      setStatus('Export terminé. Le film est prêt à télécharger.');
      await ffmpeg.deleteFile('concat.txt');
      for (const name of names) await ffmpeg.deleteFile(name);
      await ffmpeg.deleteFile('output.mp4');
      setEngineLog('');
    } catch (error) {
      setStatus(`Export impossible : ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setExporting(false);
    }
  };

  const totalDuration = clips.reduce((sum, clip) => sum + (clip.end - clip.start) / clip.speed, 0);

  return (
    <div className="space-y-4" data-screen="studio-video">
      <StudioToolHeader
        appId="video"
        actions={
          <>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-xs text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
            >
              <Upload className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Importer
            </button>
            <button
              type="button"
              onClick={() => void exportVideo()}
              disabled={clips.length === 0 || exporting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {exporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.8} aria-hidden="true" />
              ) : (
                <Film className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              )}
              Exporter MP4
            </button>
          </>
        }
      />
      <input ref={fileRef} type="file" accept="video/*" multiple className="hidden" onChange={(event) => void addFiles(event.target.files)} />

      <div className="grid gap-3 xl:grid-cols-[230px_minmax(0,1fr)_260px]">
        <aside className="space-y-3">
          <section className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <h2 className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">Clips</h2>
            <div className="mt-2 max-h-40 space-y-1 overflow-y-auto xl:max-h-80">
              {clips.map((clip, index) => (
                <div
                  key={clip.id}
                  className={`rounded-lg border p-2 transition-colors ${
                    selectedId === clip.id ? 'border-accent/50 bg-white/[0.07]' : 'border-white/10 bg-white/[0.02]'
                  }`}
                >
                  <button type="button" onClick={() => setSelectedId(clip.id)} className="w-full text-left">
                    <span className="flex items-center gap-1.5 text-[11px] text-ink-primary">
                      <Clapperboard className="h-3.5 w-3.5 text-accent" strokeWidth={1.8} aria-hidden="true" />
                      <span className="truncate">{clip.name}</span>
                    </span>
                    <span className="mt-0.5 block text-[10px] text-ink-muted">
                      {formatTime(clip.end - clip.start)} · {clip.speed}× · clip {index + 1}
                    </span>
                  </button>
                  <div className="mt-1 flex gap-1">
                    <button type="button" aria-label="Monter" onClick={() => moveClip(clip.id, -1)} className="rounded border border-white/10 p-1 text-ink-secondary hover:text-ink-primary">
                      <ArrowUp className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                    </button>
                    <button type="button" aria-label="Descendre" onClick={() => moveClip(clip.id, 1)} className="rounded border border-white/10 p-1 text-ink-secondary hover:text-ink-primary">
                      <ArrowDown className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                    </button>
                    <button type="button" aria-label="Supprimer" onClick={() => removeClip(clip.id)} className="ml-auto rounded border border-red-300/20 p-1 text-red-200 hover:bg-red-400/10">
                      <Trash2 className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
              {clips.length === 0 ? <p className="px-1 py-2 text-[11px] text-ink-muted">Aucun clip importé.</p> : null}
            </div>
          </section>
        </aside>

        <section className="liquid-glass-panel overflow-hidden rounded-xl border border-white/10 bg-black/40">
          <div className="flex items-center justify-between border-b border-white/10 px-2.5 py-2 text-[10px] text-ink-muted">
            <span className="inline-flex items-center gap-1">
              <Play className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Aperçu
            </span>
            <span>{formatTime(totalDuration)} au total</span>
          </div>
          <div className="flex aspect-video items-center justify-center bg-black">
            {selected ? (
              <video key={selected.id} ref={videoRef} src={selected.url} controls className="h-full w-full object-contain" />
            ) : (
              <div className="text-center">
                <Clapperboard className="mx-auto h-8 w-8 text-ink-muted" strokeWidth={1.4} aria-hidden="true" />
                <p className="mt-2 text-xs text-ink-muted">Importe une vidéo pour la prévisualiser.</p>
              </div>
            )}
          </div>
          <div className="border-t border-white/10 px-2.5 py-2">
            <div className="flex h-10 gap-0.5 overflow-hidden rounded-md border border-white/10 bg-black/30">
              {clips.map((clip) => (
                <button
                  key={clip.id}
                  type="button"
                  onClick={() => setSelectedId(clip.id)}
                  style={{ width: `${Math.max(4, ((clip.end - clip.start) / Math.max(0.1, totalDuration)) * 100)}%` }}
                  className={`h-full border-r border-black/40 text-[9px] transition-opacity ${
                    selectedId === clip.id ? 'bg-accent/70 text-accent-contrast' : 'bg-accent/25 text-ink-primary hover:bg-accent/40'
                  }`}
                >
                  {formatTime(clip.end - clip.start)}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-white/10 px-2.5 py-1.5 text-[10px] text-ink-muted">
            <span>{status}</span>
            <span>{clips.length} clip(s)</span>
          </div>
        </section>

        <aside className="space-y-3">
          {selected ? (
            <section className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <h2 className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                <Scissors className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                Découpe
              </h2>
              <div className="mt-2 space-y-2">
                <label className="block text-[10px] text-ink-muted">
                  Début · {formatTime(selected.start)}
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0.1, selected.end - 0.1)}
                    step={0.1}
                    value={selected.start}
                    onChange={(event) => updateClip(selected.id, { start: Math.min(Number(event.target.value), selected.end - 0.1) })}
                    className="mt-1 w-full accent-[var(--accent-primary)]"
                  />
                </label>
                <label className="block text-[10px] text-ink-muted">
                  Fin · {formatTime(selected.end)}
                  <input
                    type="range"
                    min={Math.min(selected.start + 0.1, selected.duration)}
                    max={selected.duration}
                    step={0.1}
                    value={selected.end}
                    onChange={(event) => updateClip(selected.id, { end: Math.max(Number(event.target.value), selected.start + 0.1) })}
                    className="mt-1 w-full accent-[var(--accent-primary)]"
                  />
                </label>
                <label className="block text-[10px] text-ink-muted">
                  Vitesse
                  <select
                    value={selected.speed}
                    onChange={(event) => updateClip(selected.id, { speed: Number(event.target.value) })}
                    className="mt-1 w-full rounded-md border border-white/10 bg-black/30 px-2 py-1.5 text-[11px] text-ink-primary outline-none"
                  >
                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map((speed) => (
                      <option key={speed} value={speed}>
                        {speed}×
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const video = videoRef.current;
                    if (video) video.currentTime = selected.start;
                  }}
                  className="w-full rounded-md border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
                >
                  Aller au début de la découpe
                </button>
              </div>
            </section>
          ) : null}

          <section className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <h2 className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">Export</h2>
            <div className="mt-2 space-y-2">
              <label className="block text-[10px] text-ink-muted">
                Résolution
                <select
                  value={resolution}
                  onChange={(event) => setResolution(event.target.value)}
                  className="mt-1 w-full rounded-md border border-white/10 bg-black/30 px-2 py-1.5 text-[11px] text-ink-primary outline-none"
                >
                  <option value="1080p">1920 × 1080</option>
                  <option value="720p">1280 × 720</option>
                  <option value="9:16">1080 × 1920 (vertical)</option>
                </select>
              </label>
              <label className="block text-[10px] text-ink-muted">
                Étalonnage
                <select
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                  className="mt-1 w-full rounded-md border border-white/10 bg-black/30 px-2 py-1.5 text-[11px] text-ink-primary outline-none"
                >
                  <option value="none">Aucun</option>
                  <option value="gray">Noir et blanc</option>
                  <option value="sepia">Sépia</option>
                  <option value="warm">Chaud</option>
                  <option value="cool">Froid</option>
                </select>
              </label>
              {exporting ? (
                <div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${Math.round(progress * 100)}%` }} />
                  </div>
                  <p className="mt-1 text-[10px] text-ink-muted">{Math.round(progress * 100)} %</p>
                </div>
              ) : null}
              {outputUrl ? (
                <button
                  type="button"
                  onClick={() => void fetch(outputUrl).then((response) => response.blob()).then((blob) => downloadBlob(blob, 'atelier-video.mp4'))}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-accent px-2 py-1.5 text-[11px] font-semibold text-accent-contrast hover:opacity-90"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  Télécharger le MP4
                </button>
              ) : null}
              <p className="max-h-20 overflow-y-auto font-mono text-[9px] leading-relaxed text-ink-muted">{engineLog}</p>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
