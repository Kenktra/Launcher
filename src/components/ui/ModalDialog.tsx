import { type ReactNode, useEffect, useId, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  maxWidthClass?: string;
}

export function ModalDialog({
  open,
  onClose,
  title,
  description,
  children,
  maxWidthClass = 'max-w-xl',
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose]);

  if (!open) {
    return null;
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      className={`liquid-glass-panel w-full ${maxWidthClass} rounded-2xl border border-white/18 bg-surface text-ink-primary shadow-2xl`}
    >
      <div className="flex flex-col max-h-[88vh]">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-4">
          <div>
            <h1 id={titleId} className="text-base font-semibold text-ink-primary">
              {title}
            </h1>
            {description ? (
              <p id={descId} className="mt-1 text-sm text-ink-secondary">
                {description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-elevated hover:text-ink-primary"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </dialog>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  isBusy?: boolean;
  children?: ReactNode;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirmer',
  cancelLabel = 'Annuler',
  destructive = false,
  isBusy = false,
  children,
}: ConfirmDialogProps) {
  return (
    <ModalDialog open={open} onClose={onClose} title={title} description={description} maxWidthClass="max-w-md">
      <div className="space-y-4">
        {destructive ? (
          <div className="flex items-start gap-3 rounded-lg border border-white/25 bg-white/[0.08] p-3 text-xs text-ink-primary">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-ink-secondary" strokeWidth={1.75} aria-hidden="true" />
            <span>Cette action sera journalisée et appliquée immédiatement sur le serveur.</span>
          </div>
        ) : null}

        {children}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            autoFocus
            disabled={isBusy}
            onClick={onClose}
            className="liquid-glass-button rounded-lg border border-white/14 bg-elevated px-4 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void onConfirm()}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 ${
              destructive
                ? 'border border-white/30 bg-white/[0.16] text-ink-primary hover:bg-white/[0.24]'
                : 'bg-accent text-accent-contrast hover:bg-accent-hover'
            }`}
          >
            {isBusy ? 'Traitement...' : confirmLabel}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
