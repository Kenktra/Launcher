import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { type ToastTone, useToastStore } from '@/stores/toastStore';

const TONE_CONFIG: Record<
  ToastTone,
  { Icon: typeof Info; border: string; iconColor: string }
> = {
  info: {
    Icon: Info,
    border: 'border-white/20',
    iconColor: 'text-ink-secondary',
  },
  success: {
    Icon: CheckCircle2,
    border: 'border-white/30',
    iconColor: 'text-ink-primary',
  },
  warning: {
    Icon: AlertTriangle,
    border: 'border-white/25',
    iconColor: 'text-ink-secondary',
  },
  error: {
    Icon: XCircle,
    border: 'border-white/35',
    iconColor: 'text-ink-primary',
  },
};

export function ToastViewport() {
  const toasts = useToastStore((s) => s.toasts);
  const dismissToast = useToastStore((s) => s.dismissToast);

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed bottom-20 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => {
        const cfg = TONE_CONFIG[toast.tone];
        const Icon = cfg.Icon;
        return (
          <div
            key={toast.id}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            className={`toast-spring liquid-glass-panel pointer-events-auto flex items-start gap-3 rounded-xl border ${cfg.border} bg-surface/95 p-3.5 shadow-xl backdrop-blur-xl`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${cfg.iconColor}`} strokeWidth={1.75} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-ink-primary">{toast.title}</p>
              {toast.description ? (
                <p className="mt-0.5 text-xs text-ink-secondary">{toast.description}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Fermer la notification"
              className="rounded-md p-1 text-ink-muted transition-colors hover:bg-elevated hover:text-ink-primary"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
