import { useEffect, useRef, useState } from 'react';
import { GripVertical } from 'lucide-react';
import {
  enabledActions,
  useContextMenuStore,
  type ContextMenuContext,
} from './contextMenus';
import { triggerHaptic } from '@/launcher/motion/haptics';

/**
 * Menu contextuel personnalisable. Seules les actions activées par
 * l'utilisateur et disposant d'un gestionnaire sont affichées, dans l'ordre
 * choisi dans les réglages.
 */
export function ContextMenu({
  context,
  x,
  y,
  actions,
  onClose,
}: {
  context: ContextMenuContext;
  x: number;
  y: number;
  actions: Record<string, () => void>;
  onClose: () => void;
}) {
  const config = useContextMenuStore((state) => state.config);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const items = enabledActions(context, config).filter((action) => Boolean(actions[action.id]));

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [onClose]);

  if (items.length === 0) return null;
  const left = typeof window !== 'undefined' ? Math.max(8, Math.min(x, window.innerWidth - 248)) : x;
  const top = typeof window !== 'undefined' ? Math.max(8, Math.min(y, window.innerHeight - 40 - items.length * 38)) : y;

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Menu contextuel"
      data-testid={`context-menu-${context}`}
      style={{ left, top }}
      className="context-menu-spring fixed z-[95] w-60 overflow-hidden rounded-xl border border-white/15 bg-base/95 p-1 shadow-2xl backdrop-blur-xl"
    >
      {items.map((action) => (
        <button
          key={action.id}
          type="button"
          role="menuitem"
          onClick={() => {
            triggerHaptic('light');
            actions[action.id]?.();
            onClose();
          }}
          className="flex w-full flex-col items-start rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-white/[0.08]"
        >
          <span className="text-xs font-medium text-ink-primary">{action.label}</span>
          <span className="text-[10px] text-ink-muted">{action.description}</span>
        </button>
      ))}
    </div>
  );
}

/** Poignée discrète sur le bord droit de l'écran : actions rapides. */
export function EdgeMenu({
  onSearch,
  onNotifications,
  onToggleLite,
  onOpenWidgets,
  onOpenProfiles,
}: {
  onSearch: () => void;
  onNotifications?: () => void;
  onToggleLite?: () => void;
  onOpenWidgets?: () => void;
  onOpenProfiles?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const actions: Record<string, () => void> = { search: onSearch };
  if (onNotifications) actions.notifications = onNotifications;
  if (onToggleLite) actions.lite = onToggleLite;
  if (onOpenWidgets) actions.widgets = onOpenWidgets;
  if (onOpenProfiles) actions.profile = onOpenProfiles;
  return (
    <>
      <button
        type="button"
        data-testid="edge-menu-button"
        aria-label="Actions rapides du bord de l’écran"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="fixed right-0 top-1/2 z-30 hidden -translate-y-1/2 items-center rounded-l-lg border border-r-0 border-white/12 bg-base/70 px-1 py-2.5 text-ink-muted backdrop-blur-md transition-colors hover:bg-white/[0.08] hover:text-ink-primary lg:inline-flex"
      >
        <GripVertical className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
      </button>
      {open ? (
        <ContextMenu
          context="edge"
          x={typeof window !== 'undefined' ? window.innerWidth - 252 : 0}
          y={typeof window !== 'undefined' ? window.innerHeight / 2 - 110 : 0}
          onClose={() => setOpen(false)}
          actions={actions}
        />
      ) : null}
    </>
  );
}

