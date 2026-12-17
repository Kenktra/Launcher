import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Download, Home, Library, Menu, Search, X } from 'lucide-react';
import {
  MOBILE_MAX_SHORTCUTS,
  MOBILE_SHORTCUTS,
  mobileShortcut,
  useMobileStore,
} from './mobileStore';
import { triggerHaptic } from '@/launcher/motion/haptics';
import './mobile.css';

/** Barre de navigation inférieure : tout est dans le tiers inférieur (pouce). */
export function MobileBottomNav({
  onOpenSearch,
  onOpenMore,
  moreOpen,
}: {
  onOpenSearch: () => void;
  onOpenMore: () => void;
  moreOpen: boolean;
}) {
  const itemClass = (active: boolean) =>
    `mobile-nav-item flex min-h-12 min-w-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[10px] font-medium transition-colors ${
      active ? 'text-accent' : 'text-ink-muted'
    }`;
  return (
    <nav
      data-testid="mobile-bottom-nav"
      aria-label="Navigation mobile"
      className="mobile-bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-base/92 px-2 pt-1.5 backdrop-blur-xl lg:hidden"
    >
      <div className="mx-auto flex max-w-lg items-end gap-1">
        <NavLink to="/" end onClick={() => triggerHaptic('selection')} className={({ isActive }) => itemClass(isActive)}>
          <Home className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          <span>Accueil</span>
        </NavLink>
        <NavLink to="/library" onClick={() => triggerHaptic('selection')} className={({ isActive }) => itemClass(isActive)}>
          <Library className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          <span>Bibliothèque</span>
        </NavLink>
        <button
          type="button"
          onClick={() => {
            triggerHaptic('light');
            onOpenSearch();
          }}
          aria-label="Rechercher"
          className="mobile-nav-search -mt-5 inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-contrast shadow-lg transition-transform active:scale-95"
        >
          <Search className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
        </button>
        <NavLink to="/downloads" aria-label="Téléchargements" onClick={() => triggerHaptic('selection')} className={({ isActive }) => itemClass(isActive)}>
          <Download className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          <span>Téléch.</span>
        </NavLink>
        <button
          type="button"
          onClick={() => {
            triggerHaptic('light');
            onOpenMore();
          }}
          aria-label="Plus"
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          className={itemClass(moreOpen)}
        >
          <Menu className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          <span>Plus</span>
        </button>
      </div>
    </nav>
  );
}

/** Panneau qui s'ouvre depuis le bas de l'écran. */
export function MobileBottomSheet({
  open,
  onClose,
  title,
  children,
  testId = 'mobile-bottom-sheet',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  testId?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] lg:hidden" role="presentation">
      <button
        type="button"
        aria-label="Fermer le panneau"
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-testid={testId}
        className="mobile-bottom-sheet absolute inset-x-0 bottom-0 max-h-[84dvh] overflow-y-auto rounded-t-3xl border-t border-white/15 bg-base/96 px-4 pt-2 shadow-2xl"
      >
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-white/25" aria-hidden="true" />
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-ink-primary">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 text-ink-secondary"
          >
            <X className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Panneau « Plus » : raccourcis personnalisables et accès secondaires. */
export function MobileMoreSheet({
  open,
  onClose,
  onOpenSearch,
}: {
  open: boolean;
  onClose: () => void;
  onOpenSearch: () => void;
}) {
  const navigate = useNavigate();
  const shortcuts = useMobileStore((state) => state.shortcuts);
  const toggleShortcut = useMobileStore((state) => state.toggleShortcut);
  const resetShortcuts = useMobileStore((state) => state.resetShortcuts);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!open) setEditing(false);
  }, [open]);

  const go = (to: string) => {
    onClose();
    navigate(to);
  };

  return (
    <MobileBottomSheet open={open} onClose={onClose} title="Plus">
      <button
        type="button"
        onClick={() => {
          onClose();
          onOpenSearch();
        }}
        className="mb-3 flex min-h-12 w-full items-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] px-3 text-sm text-ink-secondary"
      >
        <Search className="h-4 w-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
        Rechercher, calculer, minuteur…
      </button>

      <section aria-label="Raccourcis rapides">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            Raccourcis ({shortcuts.length}/{MOBILE_MAX_SHORTCUTS})
          </h3>
          <button
            type="button"
            onClick={() => setEditing((value) => !value)}
            className="rounded-lg border border-white/12 px-2.5 py-1 text-[11px] font-medium text-ink-secondary"
          >
            {editing ? 'Terminer' : 'Personnaliser'}
          </button>
        </div>

        {!editing ? (
          <div className="grid grid-cols-3 gap-2">
            {shortcuts.map((id) => {
              const shortcut = mobileShortcut(id);
              if (!shortcut) return null;
              const Icon = shortcut.icon;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => go(shortcut.to)}
                  className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-2 text-xs text-ink-primary transition-colors active:bg-white/[0.09]"
                >
                  <Icon className="h-5 w-5 text-accent" strokeWidth={1.8} aria-hidden="true" />
                  <span className="w-full truncate text-center">{shortcut.label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-1.5">
            {MOBILE_SHORTCUTS.map((shortcut) => {
              const Icon = shortcut.icon;
              const checked = shortcuts.includes(shortcut.id);
              return (
                <label
                  key={shortcut.id}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-white/10 px-2.5 text-xs text-ink-secondary"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleShortcut(shortcut.id)}
                    aria-label={`Raccourci ${shortcut.label}`}
                    className="h-4 w-4 accent-[var(--accent-primary)]"
                  />
                  <Icon className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
                  {shortcut.label}
                </label>
              );
            })}
            <button
              type="button"
              onClick={resetShortcuts}
              className="mt-1 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] text-ink-muted"
            >
              Réinitialiser les raccourcis
            </button>
          </div>
        )}
      </section>

      <section className="mt-4" aria-label="Tous les espaces">
        <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Tous les espaces</h3>
        <div className="grid grid-cols-2 gap-1.5">
          {MOBILE_SHORTCUTS.map((shortcut) => {
            const Icon = shortcut.icon;
            return (
              <button
                key={shortcut.id}
                type="button"
                onClick={() => go(shortcut.to)}
                className="flex min-h-11 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.025] px-2.5 text-left text-xs text-ink-secondary active:bg-white/[0.08]"
              >
                <Icon className="h-4 w-4 shrink-0 text-accent" strokeWidth={1.8} aria-hidden="true" />
                <span className="truncate">{shortcut.label}</span>
              </button>
            );
          })}
        </div>
      </section>
    </MobileBottomSheet>
  );
}
