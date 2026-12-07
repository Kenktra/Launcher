import { useState } from 'react';
import { Play, ShieldAlert } from 'lucide-react';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { useDesktopStore } from '@/stores/desktopStore';
import { useToastStore } from '@/stores/toastStore';

export function FirstLaunchSecurityModal() {
  const pending = useDesktopStore((s) => s.pendingFirstLaunch);
  const cancelPending = useDesktopStore((s) => s.cancelPendingFirstLaunch);
  const confirmAndPlay = useDesktopStore((s) => s.confirmFirstLaunchAndPlay);
  const pushToast = useToastStore((s) => s.pushToast);
  const [isLaunching, setIsLaunching] = useState(false);

  const isOpen = Boolean(pending && !pending.firstLaunchConfirmed);

  if (!pending || pending.firstLaunchConfirmed) {
    return null;
  }

  const handleConfirm = async () => {
    setIsLaunching(true);
    try {
      await confirmAndPlay();
      pushToast({
        tone: 'success',
        title: `Exécution démarrée : ${pending.gameTitle}`,
        description: 'Processus supervisé à moindre privilège.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Échec du lancement sécurisé',
        description: err instanceof Error ? err.message : 'Erreur du pont IPC Tauri',
      });
    } finally {
      setIsLaunching(false);
    }
  };

  return (
    <ModalDialog
      open={isOpen}
      onClose={cancelPending}
      title="Confirmation de sécurité — Premier lancement d'exécutable tiers"
      description="Vérifiez l'origine et l'empreinte cryptographique du binaire avant d'autoriser son exécution locale."
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-lg border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" strokeWidth={1.75} aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold text-amber-100">
              Exécution confinée sans élévation administrateur
            </p>
            <p>
              GameLauncher lancera cet exécutable sous les privilèges utilisateur standard, dans son
              répertoire isolé, après vérification de son manifeste et de sa somme SHA-256.
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-2.5 rounded-lg border border-border-subtle bg-base p-4 text-xs">
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">Jeu / Version</dt>
            <dd className="font-medium text-ink-primary">
              {pending.gameTitle} ({pending.installedVersion})
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">Point d'entrée</dt>
            <dd className="font-mono text-ink-primary">{pending.entryPoint}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">Runtime / Architecture</dt>
            <dd className="font-mono text-ink-secondary">
              {pending.runtime} • {pending.platform}/{pending.architecture}
            </dd>
          </div>
          <div className="space-y-1 pt-1 border-t border-border-subtle">
            <dt className="text-ink-muted">Dossier d'installation</dt>
            <dd className="break-all font-mono text-[11px] text-ink-secondary">{pending.installPath}</dd>
          </div>
          <div className="space-y-1 pt-1 border-t border-border-subtle">
            <dt className="text-ink-muted">Empreinte SHA-256</dt>
            <dd className="break-all font-mono text-[11px] text-emerald-300">{pending.sha256}</dd>
          </div>
        </dl>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            autoFocus
            disabled={isLaunching}
            onClick={cancelPending}
            className="rounded-lg border border-border-subtle bg-elevated px-4 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-surface-hover"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={isLaunching}
            onClick={() => void handleConfirm()}
            className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-contrast transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            <Play className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>{isLaunching ? 'Démarrage...' : 'Autoriser et lancer'}</span>
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
