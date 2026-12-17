import { useEffect, useRef, useState } from 'react';
import {
  BriefcaseBusiness,
  Check,
  Feather,
  Gamepad2,
  Palette,
  SlidersHorizontal,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useToastStore } from '@/stores/toastStore';
import { useProfileStore } from './store';
import { profileModeLabel, type ProfileIcon } from './types';

export const PROFILE_ICONS: Record<ProfileIcon, LucideIcon> = {
  briefcase: BriefcaseBusiness,
  gamepad: Gamepad2,
  feather: Feather,
  zap: Zap,
  palette: Palette,
  sliders: SlidersHorizontal,
};

/** Petite pilule discrète en haut de l'écran : mode actif et changement en un clic. */
export function ModePill() {
  const profiles = useProfileStore((state) => state.profiles);
  const activeProfileId = useProfileStore((state) => state.activeProfileId);
  const applyProfile = useProfileStore((state) => state.applyProfile);
  const pushToast = useToastStore((state) => state.pushToast);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const active = profiles.find((profile) => profile.id === activeProfileId) ?? profiles[0];
  const ActiveIcon = PROFILE_ICONS[active.icon] ?? SlidersHorizontal;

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

  const selectProfile = (id: string) => {
    const target = profiles.find((profile) => profile.id === id);
    if (!target) return;
    const ok = applyProfile(id);
    setOpen(false);
    if (ok) {
      pushToast({
        tone: 'success',
        title: `${profileModeLabel(target.name)} activé`,
        description: 'Réglages appliqués immédiatement, sans redémarrage.',
      });
    }
  };

  return (
    <div ref={rootRef} className="relative inline-flex" data-testid="mode-pill">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Profil actif : ${profileModeLabel(active.name)}. Changer de profil`}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-base/60 px-2.5 py-1 text-[11px] font-medium text-ink-secondary backdrop-blur-md transition-colors hover:bg-white/[0.07] hover:text-ink-primary"
      >
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{ backgroundColor: active.accent }}
          aria-hidden="true"
        />
        <ActiveIcon className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="max-w-[11rem] truncate">{profileModeLabel(active.name)}</span>
      </button>
      {open ? (
        <div
          role="menu"
          aria-label="Changer de profil"
          className="glass-panel absolute right-0 top-[calc(100%+0.4rem)] z-50 w-60 rounded-xl border border-white/12 bg-base/95 p-1.5 shadow-strong backdrop-blur-xl"
        >
          {profiles.map((profile) => {
            const Icon = PROFILE_ICONS[profile.icon] ?? SlidersHorizontal;
            const isActive = profile.id === active.id;
            return (
              <button
                key={profile.id}
                type="button"
                role="menuitemradio"
                aria-checked={isActive}
                onClick={() => selectProfile(profile.id)}
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
                  isActive
                    ? 'bg-white/[0.1] text-ink-primary'
                    : 'text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary'
                }`}
              >
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/10"
                  style={{ backgroundColor: `${profile.accent}22`, color: profile.accent }}
                  aria-hidden="true"
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0 flex-1 truncate">{profileModeLabel(profile.name)}</span>
                {!profile.builtin ? (
                  <span className="shrink-0 text-[9px] uppercase tracking-wide text-ink-muted">Perso</span>
                ) : null}
                {isActive ? <Check className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
