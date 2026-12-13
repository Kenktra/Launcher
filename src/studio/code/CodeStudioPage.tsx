import { useEffect, useRef, useState } from 'react';
import * as monaco from 'monaco-editor';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import TsWorker from 'monaco-editor/language/typescript/ts.worker?worker';
import * as esbuild from 'esbuild-wasm';
import wasmUrl from 'esbuild-wasm/esbuild.wasm?url';
import {
  Braces,
  Download,
  Eye,
  FileCode2,
  Play,
  RotateCcw,
  Save,
  Square,
  Terminal,
  Trash2,
} from 'lucide-react';
import { StudioToolHeader } from '@/studio/StudioShell';
import { STUDIO_PROJECT_KEYS } from '@/studio/store';

const PROJECT_KEY = STUDIO_PROJECT_KEYS.code[0];
let esbuildInitPromise: Promise<void> | null = null;

const workerScope = self as unknown as {
  MonacoEnvironment?: { getWorker: (workerId: string, label: string) => Worker };
};
workerScope.MonacoEnvironment = {
  getWorker(_workerId, label) {
    if (label === 'typescript' || label === 'javascript') return new TsWorker();
    return new EditorWorker();
  },
};

const FILE_LANGUAGES: Record<string, string> = {
  'main.ts': 'typescript',
  'styles.css': 'css',
  'index.html': 'html',
};

const DEFAULT_FILES: Record<string, string> = {
  'main.ts': `type Product = { name: string; price: number };

const cart: Product[] = [
  { name: 'Clavier', price: 89 },
  { name: 'Souris', price: 45 },
  { name: 'Écran', price: 249 },
];

const total = cart.reduce((sum, product) => sum + product.price, 0);

console.log('Panier :', cart.map((product) => product.name).join(', '));
console.log('Total :', total.toFixed(2), '€');
console.log('Moyenne :', (total / cart.length).toFixed(2), '€');

const formatPrice = (value: number): string =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(value);

console.log('Prix formaté :', formatPrice(total));
`,
  'styles.css': `:root {
  color-scheme: dark;
  font-family: Inter, system-ui, sans-serif;
}

body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at 20% 10%, #164e63, #07111c 60%);
  color: #e2e8f0;
}

.card {
  padding: 2rem 2.5rem;
  border-radius: 1.25rem;
  border: 1px solid rgb(255 255 255 / 0.12);
  background: rgb(15 23 42 / 0.72);
  backdrop-filter: blur(18px);
}

h1 {
  margin: 0 0 0.5rem;
  font-size: 1.6rem;
}

p {
  margin: 0;
  color: #94a3b8;
}
`,
  'index.html': `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Atelier Code</title>
  </head>
  <body>
    <main class="card">
      <h1>Atelier Code</h1>
      <p>Modifie le HTML et le CSS pour voir l'aperçu en direct.</p>
    </main>
  </body>
</html>
`,
};

interface ConsoleEntry {
  level: 'log' | 'warn' | 'error';
  text: string;
}

function loadFiles(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(PROJECT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { files?: Record<string, string> };
      if (parsed.files && Object.keys(parsed.files).length > 0) return parsed.files;
    }
  } catch {
    // projet illisible : on repart du modèle
  }
  return { ...DEFAULT_FILES };
}

function buildWorkerSource(code: string): string {
  return `
const format = (value) => {
  try {
    if (typeof value === 'string') return value;
    if (value instanceof Error) return value.stack || value.message;
    const json = JSON.stringify(value);
    return json === undefined ? String(value) : json;
  } catch {
    return String(value);
  }
};
self.console = {
  log: (...args) => self.postMessage({ type: 'log', level: 'log', text: args.map(format).join(' ') }),
  info: (...args) => self.postMessage({ type: 'log', level: 'log', text: args.map(format).join(' ') }),
  warn: (...args) => self.postMessage({ type: 'log', level: 'warn', text: args.map(format).join(' ') }),
  error: (...args) => self.postMessage({ type: 'log', level: 'error', text: args.map(format).join(' ') }),
};
self.addEventListener('error', (event) => {
  self.postMessage({ type: 'log', level: 'error', text: event.message });
});
try {
  ${code}
} catch (error) {
  self.postMessage({ type: 'log', level: 'error', text: format(error) });
}
self.postMessage({ type: 'done' });
`;
}

export function CodeStudioPage() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const [files, setFiles] = useState<Record<string, string>>(loadFiles);
  const filesRef = useRef(files);
  const [activeFile, setActiveFile] = useState('main.ts');
  const activeFileRef = useRef('main.ts');
  const [logs, setLogs] = useState<ConsoleEntry[]>([]);
  const [running, setRunning] = useState(false);
  const [showPreview, setShowPreview] = useState(true);
  const [status, setStatus] = useState('Prêt. Ctrl+Entrée pour compiler et exécuter.');
  const runningRef = useRef(false);
  const saveRef = useRef<() => void>(() => {});
  const runRef = useRef<() => void>(() => {});

  const saveProject = () => {
    try {
      window.localStorage.setItem(PROJECT_KEY, JSON.stringify({ files: filesRef.current }));
      setStatus('Projet de code enregistré sur cet appareil.');
    } catch {
      setStatus('Espace insuffisant : le projet n’a pas pu être enregistré.');
    }
  };
  saveRef.current = saveProject;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const editor = monaco.editor.create(container, {
      value: filesRef.current[activeFileRef.current] ?? '',
      language: FILE_LANGUAGES[activeFileRef.current] ?? 'plaintext',
      theme: 'vs-dark',
      automaticLayout: true,
      fontSize: 13,
      fontFamily: 'ui-monospace, "Cascadia Code", SFMono-Regular, monospace',
      fontLigatures: true,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      smoothScrolling: true,
      padding: { top: 12, bottom: 12 },
      tabSize: 2,
      wordWrap: 'on',
      renderLineHighlight: 'all',
    });
    editorRef.current = editor;
    editor.onDidChangeModelContent(() => {
      const value = editor.getValue();
      setFiles((previous) => {
        const next = { ...previous, [activeFileRef.current]: value };
        filesRef.current = next;
        return next;
      });
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => saveRef.current());
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => runRef.current());
    return () => {
      editor.dispose();
      editorRef.current = null;
    };
  }, []);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((!event.ctrlKey && !event.metaKey) || event.key !== 'Enter') return;
      const target = event.target as HTMLElement | null;
      if (!target?.closest('[data-screen="studio-code"]')) return;
      event.preventDefault();
      runRef.current();
    };
    window.addEventListener('keydown', handleShortcut, true);
    return () => window.removeEventListener('keydown', handleShortcut, true);
  }, []);

  const openFile = (name: string) => {
    activeFileRef.current = name;
    setActiveFile(name);
    const editor = editorRef.current;
    if (!editor) return;
    editor.setValue(filesRef.current[name] ?? '');
    const model = editor.getModel();
    if (model) monaco.editor.setModelLanguage(model, FILE_LANGUAGES[name] ?? 'plaintext');
  };

  const resetProject = () => {
    filesRef.current = { ...DEFAULT_FILES };
    setFiles(filesRef.current);
    activeFileRef.current = 'main.ts';
    setActiveFile('main.ts');
    const editor = editorRef.current;
    if (editor) {
      editor.setValue(DEFAULT_FILES['main.ts']);
      const model = editor.getModel();
      if (model) monaco.editor.setModelLanguage(model, 'typescript');
    }
    setLogs([]);
    setStatus('Modèle d’exemple restauré.');
  };

  const downloadProject = () => {
    const content = Object.entries(filesRef.current)
      .map(([name, source]) => `/* ===== ${name} ===== */\n${source}`)
      .join('\n\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'atelier-code.txt';
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const run = async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setLogs([]);
    setRunning(true);
    setStatus('Compilation…');
    try {
      esbuildInitPromise ??= esbuild.initialize({ wasmURL: wasmUrl });
      await esbuildInitPromise;
      const result = await esbuild.build({
        stdin: {
          contents: filesRef.current['main.ts'] ?? '',
          loader: 'ts',
          sourcefile: 'main.ts',
          resolveDir: '/',
        },
        bundle: true,
        write: false,
        format: 'iife',
        platform: 'browser',
        target: 'es2020',
      });
      const code = result.outputFiles[0]?.text ?? '';
      const worker = new Worker(URL.createObjectURL(new Blob([buildWorkerSource(code)], { type: 'text/javascript' })));
      const timeout = window.setTimeout(() => {
        worker.terminate();
        runningRef.current = false;
        setRunning(false);
        setStatus('Temps limite atteint (8 s).');
        setLogs((previous) => [...previous, { level: 'error', text: 'Temps limite atteint (8 s).' }]);
      }, 8000);
      worker.onmessage = (event: MessageEvent<{ type: string; level?: string; text?: string }>) => {
        const data = event.data;
        if (data.type === 'log') {
          setLogs((previous) => [
            ...previous,
            {
              level: data.level === 'error' ? 'error' : data.level === 'warn' ? 'warn' : 'log',
              text: data.text ?? '',
            },
          ]);
        }
        if (data.type === 'done') {
          window.clearTimeout(timeout);
          worker.terminate();
          runningRef.current = false;
          setRunning(false);
          setStatus('Exécution terminée.');
        }
      };
      worker.onerror = (event) => {
        window.clearTimeout(timeout);
        worker.terminate();
        runningRef.current = false;
        setRunning(false);
        setLogs((previous) => [...previous, { level: 'error', text: event.message }]);
        setStatus('Erreur pendant l’exécution.');
      };
      setStatus('Exécution en cours…');
    } catch (error) {
      runningRef.current = false;
      setRunning(false);
      setStatus('Compilation impossible.');
      setLogs([{ level: 'error', text: error instanceof Error ? error.message : String(error) }]);
    }
  };

  runRef.current = () => void run();

  const previewHtml = (files['index.html'] ?? '').replace(
    '</head>',
    `<style>${files['styles.css'] ?? ''}</style></head>`,
  );

  return (
    <div className="space-y-4" data-screen="studio-code">
      <StudioToolHeader
        appId="code"
        actions={
          <>
            <button
              type="button"
              onClick={() => void run()}
              disabled={running}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {running ? (
                <Square className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              ) : (
                <Play className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              )}
              {running ? 'Exécution…' : 'Compiler & exécuter'}
            </button>
            <button
              type="button"
              onClick={saveProject}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-xs text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
            >
              <Save className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Enregistrer
            </button>
            <button
              type="button"
              onClick={downloadProject}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-xs text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Télécharger
            </button>
          </>
        }
      />

      <div className="grid gap-3 xl:grid-cols-[180px_minmax(0,1fr)_300px]">
        <aside className="space-y-3">
          <section className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-2">
            <h2 className="px-1 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">Projet</h2>
            <div className="mt-1.5 space-y-0.5">
              {Object.keys(files).map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => openFile(name)}
                  className={`flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-[11px] transition-colors ${
                    activeFile === name
                      ? 'bg-white/[0.09] text-ink-primary'
                      : 'text-ink-secondary hover:bg-white/[0.05] hover:text-ink-primary'
                  }`}
                >
                  <FileCode2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                  <span className="truncate">{name}</span>
                </button>
              ))}
            </div>
          </section>
          <button
            type="button"
            onClick={resetProject}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            Restaurer le modèle
          </button>
          <section className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] text-ink-muted">
            <p className="flex items-center gap-1.5 font-medium text-ink-secondary">
              <Braces className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              TypeScript → JavaScript
            </p>
            <p className="mt-1.5 leading-relaxed">
              Le code est transpilé avec esbuild, puis exécuté dans un worker isolé. Les erreurs et les logs apparaissent
              dans la console.
            </p>
            <p className="mt-2 leading-relaxed">Ctrl+S enregistre · Ctrl+Entrée compile et exécute.</p>
          </section>
        </aside>

        <section className="liquid-glass-panel overflow-hidden rounded-xl border border-white/10 bg-[#0b1220]">
          <div className="flex items-center gap-1 border-b border-white/10 px-2 py-1.5">
            {Object.keys(files).map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => openFile(name)}
                className={`rounded-md px-2.5 py-1 text-[11px] transition-colors ${
                  activeFile === name
                    ? 'bg-white/[0.09] text-ink-primary'
                    : 'text-ink-secondary hover:bg-white/[0.05] hover:text-ink-primary'
                }`}
              >
                {name}
              </button>
            ))}
            <span className="ml-auto text-[10px] text-ink-muted">{status}</span>
          </div>
          <div ref={containerRef} className="h-[360px] w-full sm:h-[480px] xl:h-[560px]" />
        </section>

        <aside className="space-y-3">
          <section className="liquid-glass-panel flex h-[280px] flex-col overflow-hidden rounded-xl border border-white/10 bg-black/40 xl:h-[420px]">
            <div className="flex items-center gap-1.5 border-b border-white/10 px-2.5 py-2">
              <Terminal className="h-3.5 w-3.5 text-accent" strokeWidth={1.8} aria-hidden="true" />
              <span className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">Console</span>
              <button
                type="button"
                onClick={() => setLogs([])}
                aria-label="Vider la console"
                className="ml-auto inline-flex items-center gap-1 rounded-md border border-white/10 px-1.5 py-1 text-[10px] text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
              >
                <Trash2 className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                Vider
              </button>
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto p-2 font-mono text-[11px]">
              {logs.length === 0 ? (
                <p className="p-1 text-ink-muted">Les sorties de console apparaîtront ici.</p>
              ) : (
                logs.map((entry, index) => (
                  <p
                    key={index}
                    className={
                      entry.level === 'error'
                        ? 'whitespace-pre-wrap break-words text-red-300'
                        : entry.level === 'warn'
                          ? 'whitespace-pre-wrap break-words text-amber-200'
                          : 'whitespace-pre-wrap break-words text-ink-secondary'
                    }
                  >
                    {entry.text}
                  </p>
                ))
              )}
            </div>
          </section>

          <section className="liquid-glass-panel overflow-hidden rounded-xl border border-white/10 bg-black/40">
            <button
              type="button"
              onClick={() => setShowPreview((visible) => !visible)}
              className="flex w-full items-center gap-1.5 border-b border-white/10 px-2.5 py-2 text-[10px] font-semibold uppercase tracking-widest text-ink-muted hover:text-ink-primary"
            >
              <Eye className="h-3.5 w-3.5 text-accent" strokeWidth={1.8} aria-hidden="true" />
              Aperçu HTML
              <span className="ml-auto text-[10px] normal-case tracking-normal">{showPreview ? 'Masquer' : 'Afficher'}</span>
            </button>
            {showPreview ? (
              <iframe
                title="Aperçu HTML"
                sandbox="allow-same-origin"
                srcDoc={previewHtml}
                className="h-[220px] w-full bg-white"
              />
            ) : null}
          </section>
        </aside>
      </div>
    </div>
  );
}
