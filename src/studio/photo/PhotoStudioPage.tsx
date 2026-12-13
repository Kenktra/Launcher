import { useEffect, useRef, useState } from 'react';
import {
  Canvas,
  Circle,
  FabricImage,
  IText,
  Rect,
  Triangle,
  filters,
} from 'fabric';
import {
  ArrowDown,
  ArrowUp,
  Circle as CircleIcon,
  Copy,
  Download,
  Image as ImageIcon,
  Layers,
  Save,
  Square,
  Trash2,
  Triangle as TriangleIcon,
  Type,
  Upload,
  Wand2,
} from 'lucide-react';
import { StudioToolHeader } from '@/studio/StudioShell';
import { STUDIO_PROJECT_KEYS } from '@/studio/store';

const PROJECT_KEY = STUDIO_PROJECT_KEYS.photo[0];
const CANVAS_WIDTH = 960;
const CANVAS_HEIGHT = 600;

interface SelectedInfo {
  type: string;
  left: number;
  top: number;
  angle: number;
  opacity: number;
  fill: string;
  width: number;
  height: number;
}

interface LayerInfo {
  index: number;
  label: string;
}

type FilterKind = 'grayscale' | 'sepia' | 'invert' | 'blur' | 'contrast' | 'saturation' | 'brightness';

function downloadDataUrl(dataUrl: string, filename: string) {
  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = filename;
  anchor.click();
}

export function PhotoStudioPage() {
  const canvasElementRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRef = useRef<Canvas | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [selected, setSelected] = useState<SelectedInfo | null>(null);
  const [layers, setLayers] = useState<LayerInfo[]>([]);
  const [status, setStatus] = useState('Importe une image ou ajoute un calque.');

  const syncSelection = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const active = canvas.getActiveObject();
    if (active) {
      const width = typeof active.getScaledWidth === 'function' ? active.getScaledWidth() : 0;
      const height = typeof active.getScaledHeight === 'function' ? active.getScaledHeight() : 0;
      setSelected({
        type: active.type ?? 'objet',
        left: Math.round(active.left ?? 0),
        top: Math.round(active.top ?? 0),
        angle: Math.round(active.angle ?? 0),
        opacity: active.opacity ?? 1,
        fill: typeof active.fill === 'string' ? active.fill : '#ffffff',
        width: Math.round(width),
        height: Math.round(height),
      });
    } else {
      setSelected(null);
    }
    setLayers(
      canvas
        .getObjects()
        .map((object, index) => ({
          index,
          label: `${object.type ?? 'objet'} ${index + 1}`,
        }))
        .reverse(),
    );
  };

  useEffect(() => {
    const element = canvasElementRef.current;
    if (!element) return;
    const canvas = new Canvas(element, {
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      backgroundColor: '#0b1220',
      preserveObjectStacking: true,
    });
    canvasRef.current = canvas;
    canvas.requestRenderAll();

    canvas.on('selection:created', syncSelection);
    canvas.on('selection:updated', syncSelection);
    canvas.on('selection:cleared', syncSelection);
    canvas.on('object:added', syncSelection);
    canvas.on('object:removed', syncSelection);
    canvas.on('object:modified', syncSelection);

    const saved = window.localStorage.getItem(PROJECT_KEY);
    if (saved) {
      void canvas
        .loadFromJSON(saved)
        .then(() => {
          canvas.requestRenderAll();
          syncSelection();
          setStatus('Projet photo restauré.');
        })
        .catch(() => setStatus('Le projet enregistré est illisible.'));
    }

    return () => {
      canvas.dispose();
      canvasRef.current = null;
    };
  }, []);

  const addImage = (file: File | undefined) => {
    const canvas = canvasRef.current;
    if (!canvas || !file) return;
    const reader = new FileReader();
    reader.onload = () => {
      void FabricImage.fromURL(String(reader.result), { crossOrigin: 'anonymous' })
        .then((image) => {
          const maxWidth = CANVAS_WIDTH * 0.8;
          if (image.width > maxWidth) image.scaleToWidth(maxWidth);
          image.set({
            left: (CANVAS_WIDTH - image.getScaledWidth()) / 2,
            top: (CANVAS_HEIGHT - image.getScaledHeight()) / 2,
          });
          canvas.add(image);
          canvas.setActiveObject(image);
          canvas.requestRenderAll();
          syncSelection();
          setStatus(`${file.name} importé.`);
        })
        .catch(() => setStatus('Image illisible.'));
    };
    reader.readAsDataURL(file);
    if (fileRef.current) fileRef.current.value = '';
  };

  const addText = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const text = new IText('Double-clique pour éditer', {
      left: 120,
      top: 120,
      fontFamily: 'Inter, sans-serif',
      fontSize: 46,
      fill: '#f8fafc',
      fontWeight: '600',
    });
    canvas.add(text);
    canvas.setActiveObject(text);
    canvas.requestRenderAll();
    syncSelection();
    setStatus('Calque texte ajouté.');
  };

  const addShape = (kind: 'rect' | 'circle' | 'triangle') => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const object =
      kind === 'rect'
        ? new Rect({ left: 200, top: 180, width: 240, height: 150, rx: 16, ry: 16, fill: '#22d3ee' })
        : kind === 'circle'
          ? new Circle({ left: 320, top: 180, radius: 95, fill: '#a78bfa' })
          : new Triangle({ left: 380, top: 160, width: 190, height: 170, fill: '#f472b6' });
    canvas.add(object);
    canvas.setActiveObject(object);
    canvas.requestRenderAll();
    syncSelection();
    setStatus('Forme ajoutée.');
  };

  const applyFilter = (kind: FilterKind) => {
    const canvas = canvasRef.current;
    const active = canvas?.getActiveObject();
    if (!canvas || !(active instanceof FabricImage)) {
      setStatus('Sélectionne d’abord une image pour appliquer un filtre.');
      return;
    }
    const image = active;
    if (kind === 'grayscale') image.filters.push(new filters.Grayscale());
    else if (kind === 'sepia') image.filters.push(new filters.Sepia());
    else if (kind === 'invert') image.filters.push(new filters.Invert());
    else if (kind === 'blur') image.filters.push(new filters.Blur({ blur: 0.15 }));
    else if (kind === 'contrast') image.filters.push(new filters.Contrast({ contrast: 0.2 }));
    else if (kind === 'saturation') image.filters.push(new filters.Saturation({ saturation: 0.25 }));
    else image.filters.push(new filters.Brightness({ brightness: 0.12 }));
    image.applyFilters();
    canvas.requestRenderAll();
    setStatus(`Filtre « ${kind} » appliqué.`);
  };

  const resetFilters = () => {
    const canvas = canvasRef.current;
    const active = canvas?.getActiveObject();
    if (!canvas || !(active instanceof FabricImage)) return;
    active.filters = [];
    active.applyFilters();
    canvas.requestRenderAll();
    setStatus('Filtres retirés de l’image.');
  };

  const updateSelected = (patch: Record<string, number | string>) => {
    const canvas = canvasRef.current;
    const active = canvas?.getActiveObject();
    if (!canvas || !active) return;
    active.set(patch);
    active.setCoords();
    canvas.requestRenderAll();
    syncSelection();
  };

  const deleteSelected = () => {
    const canvas = canvasRef.current;
    const active = canvas?.getActiveObject();
    if (!canvas || !active) return;
    canvas.remove(active);
    canvas.discardActiveObject();
    canvas.requestRenderAll();
    syncSelection();
    setStatus('Calque supprimé.');
  };

  const duplicateSelected = () => {
    const canvas = canvasRef.current;
    const active = canvas?.getActiveObject();
    if (!canvas || !active) return;
    void active.clone().then((clone) => {
      clone.set({ left: (active.left ?? 0) + 24, top: (active.top ?? 0) + 24 });
      canvas.add(clone);
      canvas.setActiveObject(clone);
      canvas.requestRenderAll();
      syncSelection();
      setStatus('Calque dupliqué.');
    });
  };

  const moveLayer = (direction: 'up' | 'down') => {
    const canvas = canvasRef.current;
    const active = canvas?.getActiveObject();
    if (!canvas || !active) return;
    if (direction === 'up') canvas.bringObjectForward(active);
    else canvas.sendObjectBackwards(active);
    canvas.requestRenderAll();
    syncSelection();
  };

  const exportCanvas = (format: 'png' | 'jpeg') => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL({
      format,
      quality: format === 'jpeg' ? 0.92 : 1,
      multiplier: 2,
    });
    downloadDataUrl(dataUrl, `atelier-photo.${format === 'jpeg' ? 'jpg' : 'png'}`);
    setStatus(`Export ${format.toUpperCase()} généré.`);
  };

  const saveProject = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      window.localStorage.setItem(PROJECT_KEY, JSON.stringify(canvas.toJSON()));
      setStatus('Projet photo enregistré sur cet appareil.');
    } catch {
      setStatus('Espace insuffisant : utilise une image plus légère ou exporte ton travail.');
    }
  };

  const setBackground = (color: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.backgroundColor = color;
    canvas.requestRenderAll();
  };

  return (
    <div className="space-y-4" data-screen="studio-photo">
      <StudioToolHeader
        appId="photo"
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
              onClick={() => exportCanvas('png')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-xs text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              PNG
            </button>
            <button
              type="button"
              onClick={saveProject}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
            >
              <Save className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Enregistrer
            </button>
          </>
        }
      />
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => addImage(event.target.files?.[0])}
      />

      <div className="grid gap-3 xl:grid-cols-[190px_minmax(0,1fr)_240px]">
        <aside className="space-y-3">
          <section className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <h2 className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">Calques</h2>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
              >
                <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                Image
              </button>
              <button
                type="button"
                onClick={addText}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
              >
                <Type className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                Texte
              </button>
              <button
                type="button"
                onClick={() => addShape('rect')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
              >
                <Square className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                Rectangle
              </button>
              <button
                type="button"
                onClick={() => addShape('circle')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
              >
                <CircleIcon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                Cercle
              </button>
              <button
                type="button"
                onClick={() => addShape('triangle')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
              >
                <TriangleIcon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                Triangle
              </button>
            </div>
          </section>

          <section className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <h2 className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">Filtres</h2>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {(
                [
                  ['grayscale', 'Noir'],
                  ['sepia', 'Sépia'],
                  ['invert', 'Inverser'],
                  ['blur', 'Flou'],
                  ['contrast', 'Contraste'],
                  ['saturation', 'Saturation'],
                  ['brightness', 'Lumière'],
                ] as [FilterKind, string][]
              ).map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => applyFilter(kind)}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-1.5 py-1.5 text-[11px] text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
                >
                  <Wand2 className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-1.5 w-full rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
            >
              Réinitialiser les filtres
            </button>
          </section>

          <label className="liquid-glass-panel block rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] text-ink-secondary">
            Fond
            <input
              type="color"
              defaultValue="#0b1220"
              onChange={(event) => setBackground(event.target.value)}
              className="mt-1 h-7 w-full cursor-pointer rounded border border-white/15 bg-transparent"
            />
          </label>
        </aside>

        <section className="liquid-glass-panel order-first overflow-hidden rounded-xl border border-white/10 bg-black/30 xl:order-none">
          <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-2.5 py-2 text-[10px] text-ink-muted">
            <Layers className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            Canevas 960 × 600 · glisse, tourne et redimensionne les calques
            <span className="w-full text-[10px] sm:hidden">
              Fais défiler le canevas horizontalement pour le voir en entier.
            </span>
          </div>
          <div className="overflow-auto p-3">
            <div className="mx-auto w-[960px] max-w-full">
              <canvas ref={canvasElementRef} />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-white/10 px-2.5 py-1.5 text-[10px] text-ink-muted">
            <span>{status}</span>
            <span>{layers.length} calque(s)</span>
          </div>
        </section>

        <aside className="space-y-3">
          <section className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <h2 className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">Calques</h2>
            <div className="mt-2 max-h-44 space-y-0.5 overflow-y-auto">
              {layers.map((layer) => (
                <button
                  key={layer.index}
                  type="button"
                  onClick={() => {
                    const canvas = canvasRef.current;
                    if (!canvas) return;
                    const object = canvas.getObjects()[layer.index];
                    if (!object) return;
                    canvas.setActiveObject(object);
                    canvas.requestRenderAll();
                    syncSelection();
                  }}
                  className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-[11px] text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
                >
                  <Layers className="h-3 w-3 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                  <span className="truncate capitalize">{layer.label}</span>
                </button>
              ))}
              {layers.length === 0 ? <p className="px-2 py-1 text-[11px] text-ink-muted">Aucun calque.</p> : null}
            </div>
          </section>

          {selected ? (
            <section className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <h2 className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">Propriétés</h2>
              <div className="mt-2 space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['left', 'X', selected.left],
                      ['top', 'Y', selected.top],
                      ['angle', 'Angle', selected.angle],
                      ['opacity', 'Opacité', selected.opacity],
                    ] as [string, string, number][]
                  ).map(([field, label, value]) => (
                    <label key={field} className="text-[10px] text-ink-muted">
                      {label}
                      <input
                        type="number"
                        step={field === 'opacity' ? 0.05 : 1}
                        value={value}
                        onChange={(event) => updateSelected({ [field]: Number(event.target.value) })}
                        className="mt-1 w-full rounded-md border border-white/10 bg-black/20 px-1.5 py-1 text-[11px] text-ink-primary outline-none focus:border-accent/60"
                      />
                    </label>
                  ))}
                </div>
                <label className="flex items-center justify-between text-[11px] text-ink-secondary">
                  Couleur
                  <input
                    type="color"
                    value={selected.fill}
                    onChange={(event) => updateSelected({ fill: event.target.value })}
                    className="h-7 w-10 cursor-pointer rounded border border-white/15 bg-transparent"
                  />
                </label>
                <div className="grid grid-cols-4 gap-1">
                  <button
                    type="button"
                    aria-label="Monter le calque"
                    onClick={() => moveLayer('up')}
                    className="inline-flex items-center justify-center rounded-md border border-white/10 bg-white/[0.03] p-1.5 text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
                  >
                    <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Descendre le calque"
                    onClick={() => moveLayer('down')}
                    className="inline-flex items-center justify-center rounded-md border border-white/10 bg-white/[0.03] p-1.5 text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
                  >
                    <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Dupliquer le calque"
                    onClick={duplicateSelected}
                    className="inline-flex items-center justify-center rounded-md border border-white/10 bg-white/[0.03] p-1.5 text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
                  >
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Supprimer le calque"
                    onClick={deleteSelected}
                    className="inline-flex items-center justify-center rounded-md border border-red-300/20 bg-red-400/10 p-1.5 text-red-200 hover:bg-red-400/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => exportCanvas('jpeg')}
                  className="w-full rounded-md border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
                >
                  Exporter en JPG
                </button>
              </div>
            </section>
          ) : (
            <p className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] text-ink-muted">
              Sélectionne un calque pour régler sa position, sa couleur et son opacité.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
