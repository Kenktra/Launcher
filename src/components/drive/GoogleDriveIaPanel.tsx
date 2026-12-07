import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Eye,
  FileCode2,
  FolderOpen,
  HardDrive,
  LogOut,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  type DriveFileItem,
  fetchDriveIaFolderSkills,
  googleSignIn,
  initAuth,
  logoutGoogleDrive,
  readDriveSkillFileContent,
} from '@/services/googleDriveService';
import { formatDate } from '@/config/env';

const BUILTIN_IA_SKILLS = [
  {
    name: 'frontend-ui-engineering / SKILL.md',
    domain: 'Design System Liquid Glass',
    summary: 'Architecture UI modulaire, accessibilité WCAG AA, états complets et hiérarchie typographique.',
  },
  {
    name: 'tailwind-design-system / SKILL.md',
    domain: 'Tokens CSS v4 & Verre Dépoli',
    summary: 'Variables sémantiques, surfaces translucides backdrop-blur et animations respectant prefers-reduced-motion.',
  },
  {
    name: 'tauri-v2-launcher / SKILL.md',
    domain: ' Pont IPC Desktop & WebRuntime',
    summary: 'Isolation des processus enfants, téléchargement HTTP Range et vérification SHA-256.',
  },
  {
    name: 'launcher-integrity-verification / SKILL.md',
    domain: 'Sécurité & Manifestes',
    summary: 'Validation stricte game.manifest.json et confinement anti-Zip Slip.',
  },
];

export function GoogleDriveIaPanel() {
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [iaFolder, setIaFolder] = useState<DriveFileItem | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [selectedFile, setSelectedFile] = useState<DriveFileItem | null>(null);
  const [fileContent, setFileContent] = useState<string | null>(null);
  const [loadingContent, setLoadingContent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = initAuth(
      (authedUser) => {
        setUser(authedUser);
        setNeedsAuth(false);
        void loadIaFolder();
      },
      () => {
        setUser(null);
        setNeedsAuth(true);
      },
    );
    return () => unsub();
  }, []);

  const loadIaFolder = async () => {
    setIsLoadingFiles(true);
    setError(null);
    try {
      const res = await fetchDriveIaFolderSkills();
      setIaFolder(res.folder);
      setDriveFiles(res.files);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur de lecture Google Drive';
      setError(msg);
      if (msg.includes('indisponible') || msg.includes('401')) {
        setNeedsAuth(true);
      }
    } finally {
      setIsLoadingFiles(false);
    }
  };

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setError(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setNeedsAuth(false);
        await loadIaFolder();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Connexion Google Drive interrompue ou bloquée par le navigateur.',
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logoutGoogleDrive();
    setUser(null);
    setNeedsAuth(true);
    setDriveFiles([]);
    setIaFolder(null);
    setSelectedFile(null);
    setFileContent(null);
  };

  const handleInspectFile = async (file: DriveFileItem) => {
    setSelectedFile(file);
    if (file.mimeType === 'application/vnd.google-apps.folder') {
      setFileContent(`Dossier Google Drive : ${file.name}\nIdentifiant : ${file.id}`);
      return;
    }
    setLoadingContent(true);
    try {
      const content = await readDriveSkillFileContent(file);
      setFileContent(content.slice(0, 6000));
    } catch (err) {
      setFileContent(
        err instanceof Error
          ? `Aperçu binaire ou lecture directe non supportée (${err.message}).`
          : 'Impossible de lire ce fichier.',
      );
    } finally {
      setLoadingContent(false);
    }
  };

  return (
    <section className="liquid-glass-panel rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <HardDrive className="h-4 w-4 text-ink-primary" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="text-base font-semibold text-ink-primary">
              Google Drive — Synchronisation du dossier « IA » (Skills)
            </h2>
          </div>
          <p className="text-xs text-ink-secondary">
            Accès en lecture seule (`drive.readonly`) au dossier `IA` de votre Google Drive pour charger et inspecter vos Skills techniques.
          </p>
        </div>

        {needsAuth ? (
          <button
            type="button"
            onClick={() => void handleLogin()}
            disabled={isLoggingIn}
            className="gsi-material-button inline-flex items-center gap-2.5 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-ink-primary shadow-md backdrop-blur-md hover:bg-white/18 disabled:opacity-50"
          >
            <div className="gsi-material-button-state" />
            <div className="gsi-material-button-content-wrapper flex items-center gap-2.5">
              <div className="gsi-material-button-icon h-4 w-4 shrink-0">
                <svg
                  version="1.1"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 48 48"
                  style={{ display: 'block' }}
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                  <path fill="none" d="M0 0h48v48H0z" />
                </svg>
              </div>
              <span className="gsi-material-button-contents">
                {isLoggingIn ? 'Connexion...' : 'Sign in with Google'}
              </span>
            </div>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-xs text-ink-secondary">
              Connecté : <strong className="text-ink-primary">{user?.email || user?.displayName}</strong>
            </span>
            <button
              type="button"
              onClick={() => void loadIaFolder()}
              disabled={isLoadingFiles}
              className="liquid-glass-button inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoadingFiles ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-base px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink-primary"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Déconnexion</span>
            </button>
          </div>
        )}
      </div>

      {error ? (
        <div className="rounded-xl border border-white/15 bg-base/80 p-3.5 text-xs text-ink-secondary">
          {error}
        </div>
      ) : null}

      {!needsAuth ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-border-subtle bg-base/75 px-4 py-3 text-xs">
            <div className="flex items-center gap-2">
              <FolderOpen className="h-4 w-4 text-ink-primary" />
              <span className="font-medium text-ink-primary">
                {iaFolder ? `Dossier détecté : /${iaFolder.name}` : 'Recherche globale Skills IA'}
              </span>
            </div>
            <span className="font-mono text-ink-muted tabular-nums">
              {driveFiles.length} élément(s) trouvé(s)
            </span>
          </div>

          {isLoadingFiles ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="h-16 animate-pulse rounded-xl bg-base/70" />
              ))}
            </div>
          ) : driveFiles.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {driveFiles.map((file) => (
                <div
                  key={file.id}
                  className="liquid-glass-card flex items-center justify-between gap-3 rounded-xl p-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-ink-primary">{file.name}</p>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      {file.modifiedTime ? `Modifié le ${formatDate(file.modifiedTime)}` : file.mimeType}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleInspectFile(file)}
                    className="liquid-glass-button inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Inspecter</span>
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-ink-secondary">
              Aucun fichier trouvé dans le dossier `IA` de ce compte Google Drive. Les 28 Skills du dépôt local restent actifs.
            </p>
          )}

          {selectedFile ? (
            <div className="rounded-xl border border-border-strong bg-base/90 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-ink-primary">
                  {selectedFile.name}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    setFileContent(null);
                  }}
                  className="text-xs text-ink-secondary hover:text-ink-primary"
                >
                  Fermer l'aperçu
                </button>
              </div>
              <pre className="max-h-60 overflow-auto rounded-lg bg-black/50 p-3 font-mono text-[11px] leading-relaxed text-ink-secondary">
                {loadingContent ? 'Chargement du fichier depuis Google Drive...' : fileContent}
              </pre>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Référentiel des Skills IA actifs dans le projet (.agents/skills / dossier IA) */}
      <div className="space-y-3 border-t border-border-subtle pt-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-ink-primary">
            <Sparkles className="h-3.5 w-3.5 text-ink-secondary" />
            <span>Skills IA chargés et appliqués au système Liquid Glass (28/28 actifs)</span>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-ink-secondary">
            <CheckCircle2 className="h-3.5 w-3.5 text-ink-primary" />
            <span>Synchronisé</span>
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {BUILTIN_IA_SKILLS.map((skill) => (
            <div
              key={skill.name}
              className="rounded-xl border border-border-subtle bg-base/60 p-3.5 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-ink-primary">
                  <FileCode2 className="h-3.5 w-3.5 text-ink-secondary" />
                  {skill.name}
                </span>
                <span className="text-[11px] text-ink-muted">{skill.domain}</span>
              </div>
              <p className="text-xs leading-relaxed text-ink-secondary">{skill.summary}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
