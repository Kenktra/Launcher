import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  LayoutPanelLeft,
  Palette,
  RotateCcw,
  Server,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { useLauncherStore } from '@/launcher/store';
import { ThemeSwitcher } from '@/launcher/components';
import {
  useAccountPreferences,
  useAccountPreferencesStore,
} from '@/launcher/accountPreferences';
import { useThemeStore } from '@/stores/themeStore';
import { useCustomizerStore } from '@/launcher/customizer/store';
import { resolveEffectiveTheme } from '@/launcher/controlCenter/effectiveTheme';
import { useToastStore } from '@/stores/toastStore';
import {
  ControlPageHeader,
  InfoLine,
  LocalPreviewNotice,
  Panel,
  PreviewBadge,
  SecurityLine,
  ServerPendingNotice,
  StatusPill,
} from './components';

function PreferenceToggle({
  id,
  title,
  description,
  checked,
  onChange,
  icon,
}: {
  id: string;
  title: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  icon: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-xl border border-white/10 bg-black/15 p-4">
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-ink-secondary">
          {icon}
        </span>
        <div className="min-w-0">
          <p id={`${id}-label`} className="text-sm font-medium text-ink-primary">
            {title}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{description}</p>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
          checked
            ? 'border-accent/60 bg-accent text-accent-contrast'
            : 'border-white/15 bg-white/[0.08] text-ink-muted'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-current shadow-sm transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}

export function ControlCenterPreferencesPage() {
  const profile = useLauncherStore((state) => state.profile);
  const preferences = useAccountPreferences(profile?.pseudo);
  const updatePreferences = useAccountPreferencesStore((state) => state.update);
  const resetPreferences = useAccountPreferencesStore((state) => state.reset);
  const activeTheme = useThemeStore((state) => state.activeTheme);
  const accountTheme = useCustomizerStore((state) => state.accounts[state.activeAccount]);
  const effectiveTheme = resolveEffectiveTheme(accountTheme, activeTheme);
  const pushToast = useToastStore((state) => state.pushToast);

  if (!profile) return null;

  const setPreference = (
    patch: Parameters<typeof updatePreferences>[1],
  ) => {
    updatePreferences(profile.pseudo, patch);
  };

  const reset = () => {
    resetPreferences(profile.pseudo);
    pushToast({
      tone: 'success',
      title: 'Préférences réinitialisées',
      description: 'Ce compte local retrouve la navigation, les animations et les notifications par défaut.',
    });
  };

  return (
    <div className="space-y-5">
      <ControlPageHeader
        title="Préférences du compte"
        description={`Ces choix s'appliquent au compte local « ${profile.displayName} » et sont conservés sur cet appareil. Chaque compte garde ses propres réglages.`}
        aside={<PreviewBadge>Appliqué localement</PreviewBadge>}
      />

      <LocalPreviewNotice>
        Les trois réglages ci-dessous sont réellement appliqués dans l’interface : largeur de la barre latérale,
        animations et messages de notification. Ils sont enregistrés séparément pour chaque compte local.
      </LocalPreviewNotice>

      <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <Panel
          title="Confort et affichage"
          description="Modifie immédiatement l’interface de ce compte."
          actions={<StatusPill tone="local">Actif</StatusPill>}
        >
          <div className="space-y-3">
            <PreferenceToggle
              id="pref-compact-nav"
              title="Navigation compacte"
              description="Réduit la largeur de la barre latérale sur ordinateur pour laisser plus de place à la bibliothèque."
              checked={preferences.compactNavigation}
              onChange={(checked) => setPreference({ compactNavigation: checked })}
              icon={<LayoutPanelLeft className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />}
            />
            <PreferenceToggle
              id="pref-reduced-motion"
              title="Réduire les animations"
              description="Supprime les mouvements décoratifs et les transitions longues pour ce compte. Le réglage global de l’appareil reste aussi respecté."
              checked={preferences.reducedMotion}
              onChange={(checked) => setPreference({ reducedMotion: checked })}
              icon={<Sparkles className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />}
            />
            <PreferenceToggle
              id="pref-notifications"
              title="Notifications dans l’application"
              description="Affiche les messages de confirmation et d’erreur en bas de l’écran. Les notifications serveur n’existent pas encore."
              checked={preferences.notifications.inApp}
              onChange={(checked) => setPreference({ notifications: { inApp: checked } })}
              icon={<Bell className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />}
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
            <p className="text-[11px] text-ink-muted">
              Dernière modification :{' '}
              {preferences.updatedAt
                ? new Date(preferences.updatedAt).toLocaleString('fr-FR', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })
                : 'valeurs par défaut'}
            </p>
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Réinitialiser ce compte
            </button>
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel
            title="Thème du compte"
            description="Le thème est déjà mémorisé par compte local. Le thème gris neutre reste le choix par défaut."
            actions={
              <Link
                to="/control-center/themes"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-primary underline decoration-white/25 underline-offset-4 hover:decoration-white/60"
              >
                Tous les thèmes
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              </Link>
            }
          >
            <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/15 p-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/[0.05]">
                <Palette className="h-4 w-4 text-ink-secondary" strokeWidth={1.8} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink-primary">{effectiveTheme.name}</p>
                <p className="truncate text-[11px] text-ink-muted">{effectiveTheme.baseTheme.description}</p>
              </div>
            </div>
            <div className="mt-4">
              <ThemeSwitcher />
            </div>
            <div className="mt-3">
              <InfoLine>
                La sélection est appliquée immédiatement et conservée pour ce compte. La création et la
                modification avancées restent dans les réglages d’apparence.
              </InfoLine>
            </div>
          </Panel>

          <Panel
            title="Restrictions et synchronisation"
            description="Le serveur pourra imposer un thème obligatoire ou un thème de rôle, et synchroniser ces choix entre appareils."
            actions={<StatusPill tone="pending">Serveur</StatusPill>}
          >
            <ServerPendingNotice compact title="Restrictions globales en attente">
              Un administrateur pourra définir des restrictions. Tant que le serveur central n’existe pas, aucune
              restriction n’est appliquée et aucune préférence n’est envoyée ailleurs.
            </ServerPendingNotice>
            <div className="mt-3 space-y-2">
              <SecurityLine>
                Priorité prévue : thème obligatoire, puis thème du rôle, puis préférence personnelle, puis thème
                global.
              </SecurityLine>
              <InfoLine>
                Les réglages de ce compte restent locaux. Ils ne sont ni publiés, ni partagés avec un autre
                compte.
              </InfoLine>
            </div>
          </Panel>
        </div>
      </div>

      <Panel title="Portée réelle de ces préférences" description="Ce qui est déjà appliqué, et ce qui attend encore la plateforme.">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-emerald-300/15 bg-emerald-300/[0.04] p-4">
            <p className="flex items-center gap-2 text-xs font-semibold text-emerald-100">
              <SlidersHorizontal className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              Appliqué maintenant
            </p>
            <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-ink-secondary">
              <li>Largeur compacte de la navigation locale.</li>
              <li>Réduction des animations de l’interface.</li>
              <li>Affichage ou masquage des messages de l’application.</li>
              <li>Thème choisi pour ce compte local.</li>
            </ul>
          </div>
          <div className="rounded-xl border border-amber-300/15 bg-amber-300/[0.04] p-4">
            <p className="flex items-center gap-2 text-xs font-semibold text-amber-100">
              <Server className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              En attente du serveur
            </p>
            <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-ink-secondary">
              <li>Restrictions imposées par un administrateur.</li>
              <li>Thèmes attribués aux rôles ou obligatoires.</li>
              <li>Synchronisation des préférences entre appareils.</li>
              <li>Notifications de plateforme et de publication.</li>
            </ul>
          </div>
        </div>
      </Panel>
    </div>
  );
}
