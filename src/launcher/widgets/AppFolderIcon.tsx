import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ShortcutApp } from './catalog';

export interface AppFolderIconProps {
  /** Applications du dossier ; la première sert de logo principal. */
  apps: ShortcutApp[];
  name: string;
  /** Force l'ouverture du dossier par un gestionnaire externe. */
  onOpenApp?: (app: ShortcutApp) => void;
}

/**
 * Icône de dossier contenant plusieurs applications : affiche le logo de
 * l'application principale et seulement un minuscule indicateur dans un coin.
 * Le survol (ou le focus) explique le contenu ; le clic ouvre la liste.
 */
export function AppFolderIcon({ apps, name, onOpenApp }: AppFolderIconProps) {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const tooltipId = useId();
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (apps.length === 0) return null;
  const primary = apps[0];
  const PrimaryIcon = primary.icon;
  const count = apps.length;
  const summary = `Dossier ${name} · ${count} applications : ${apps.map((app) => app.label).join(', ')}`;

  return (
    <div
      ref={rootRef}
      className="relative flex w-full flex-col items-center"
      data-testid={`app-folder-${name}`}
    >
      <button
        type="button"
        aria-label={`Dossier ${name} — ${count} applications`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-describedby={hovered && !open ? tooltipId : undefined}
        title={summary}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full flex-col items-center gap-1 rounded-lg border border-white/8 bg-white/[0.03] px-1 py-2 text-center transition-colors hover:border-white/20 hover:bg-white/[0.07]"
      >
        <span className="relative inline-flex h-4 w-4 items-center justify-center">
          <PrimaryIcon className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
          <span
            data-testid="folder-indicator"
            aria-hidden="true"
            className="absolute -bottom-1 -right-1 flex h-2.5 w-2.5 items-center justify-center rounded-full border border-white/25 bg-base"
          >
            <span className="h-1 w-1 rounded-full bg-accent" />
          </span>
        </span>
        <span className="w-full truncate text-[9px] text-ink-secondary">{name}</span>
      </button>

      {hovered && !open ? (
        <div
          id={tooltipId}
          role="tooltip"
          className="pointer-events-none absolute left-1/2 top-full z-40 mt-1.5 w-44 -translate-x-1/2 rounded-lg border border-white/12 bg-base/95 px-2.5 py-2 text-left text-[10px] text-ink-secondary shadow-xl backdrop-blur-xl"
        >
          <p className="font-semibold text-ink-primary">Dossier · {count} applications</p>
          <p className="mt-0.5 text-ink-muted">{apps.map((app) => app.label).join(', ')}</p>
        </div>
      ) : null}

      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label={`Applications du dossier ${name}`}
          className="absolute left-1/2 top-full z-40 mt-1.5 w-48 -translate-x-1/2 rounded-xl border border-white/12 bg-base/95 p-1.5 text-left shadow-strong backdrop-blur-xl"
        >
          <p className="px-2 pb-1 text-[10px] font-semibold text-ink-primary">
            Dossier {name} · {count} applications
          </p>
          {apps.map((app) => {
            const Icon = app.icon;
            const content = (
              <>
                <Icon className="h-3.5 w-3.5 shrink-0 text-accent" strokeWidth={1.8} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-ink-primary">{app.label}</span>
                  <span className="block truncate text-[10px] text-ink-muted">{app.hint}</span>
                </span>
              </>
            );
            if (onOpenApp) {
              return (
                <button
                  key={app.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onOpenApp(app);
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/[0.07]"
                >
                  {content}
                </button>
              );
            }
            return (
              <Link
                key={app.id}
                to={app.to}
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/[0.07]"
              >
                {content}
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
