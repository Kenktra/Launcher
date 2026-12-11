import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Copy,
  Globe,
  Lock,
  Palette,
  Plus,
  Search,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { useLauncherStore } from '@/launcher/store';
import {
  useCustomizerStore,
} from '@/launcher/customizer/store';
import {
  LIQUID_GLASS_THEMES,
  useThemeStore,
  type LiquidGlassThemeDefinition,
} from '@/stores/themeStore';
import { ThemePromptDialog } from '@/launcher/customizer/ThemePromptDialog';
import { THEME_PRIORITY, THEME_SCOPES } from '@/launcher/controlCenter/model';
import { resolveEffectiveTheme } from '@/launcher/controlCenter/effectiveTheme';
import {
  ControlPageHeader,
  EmptyState,
  InfoLine,
  LocalPreviewNotice,
  Panel,
  PendingAction,
  SecurityLine,
  ServerOnlyBadge,
  ServerPendingNotice,
  StatusPill,
} from './components';

const FILTERS = [
  { id: 'all', label: 'Tous' },
  { id: 'neutral', label: 'Gris neutre' },
  { id: 'glass', label: 'Liquid Glass' },
  { id: 'custom', label: 'Mes thèmes' },
] as const;

type ThemeFilter = (typeof FILTERS)[number]['id'];

interface ThemeCardModel {
  key: string;
  id: string;
  kind: 'builtin' | 'custom';
  name: string;
  subtitle: string;
  description: string;
  badge: string;
  swatches: [string, string, string];
  definition: LiquidGlassThemeDefinition;
  baseThemeId: string;
  baseName: string;
}

const SCOPE_ICONS = {
  public: Globe,
  private: Lock,
  admins: Shield,
  group: Users,
} as const;

function isNeutralTheme(theme: LiquidGlassThemeDefinition): boolean {
  return theme.style === 'neutral' || theme.id === 'neutral-gray';
}

function familyLabel(theme: LiquidGlassThemeDefinition): string {
  return isNeutralTheme(theme) ? 'Gris neutre' : 'Liquid Glass';
}

function formatCustomDate(value: string): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function ControlCenterThemesPage() {
  const availableThemes = useThemeStore((state) => state.availableThemes);
  const activeTheme = useThemeStore((state) => state.activeTheme);
  const currentThemeId = useThemeStore((state) => state.themeId);
  const profile = useLauncherStore((state) => state.profile);

  const accounts = useCustomizerStore((state) => state.accounts);
  const activeAccount = useCustomizerStore((state) => state.activeAccount);
  const account = accounts[activeAccount];
  const selectAccountTheme = useCustomizerStore((state) => state.selectTheme);
  const duplicateTheme = useCustomizerStore((state) => state.duplicateTheme);
  const dedsecUnlocked = useCustomizerStore((state) => state.dedsecUnlocked);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ThemeFilter>('all');
  const [creatorOpen, setCreatorOpen] = useState(false);

  const selectedThemeId = account?.selectedThemeId ?? currentThemeId;
  const visibleThemes = useMemo(
    () =>
      availableThemes.filter(
        (theme) =>
          theme.id !== 'dedsec' ||
          dedsecUnlocked ||
          currentThemeId === 'dedsec' ||
          selectedThemeId === 'dedsec',
      ),
    [availableThemes, dedsecUnlocked, currentThemeId, selectedThemeId],
  );
  const effectiveTheme = resolveEffectiveTheme(account, activeTheme);
  const selectedCustom = effectiveTheme.customTheme;
  const effectiveDefinition = effectiveTheme.baseTheme;
  const effectiveName = effectiveTheme.name;
  const accountLabel = profile?.displayName ?? 'Compte local';
  const canApplyLocally = Boolean(account);

  const builtinCards = useMemo<ThemeCardModel[]>(
    () =>
      visibleThemes.map((theme) => ({
        key: `builtin:${theme.id}`,
        id: theme.id,
        kind: 'builtin',
        name: theme.name,
        subtitle: theme.subtitle,
        description: theme.description,
        badge: theme.badge,
        swatches: theme.previewSwatches,
        definition: theme,
        baseThemeId: theme.id,
        baseName: theme.name,
      })),
    [visibleThemes],
  );

  const customCards = useMemo<ThemeCardModel[]>(() => {
    const customThemes = account?.customThemes ?? [];
    return [...customThemes]
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .map((custom) => {
        const base =
          LIQUID_GLASS_THEMES[custom.baseThemeId] ?? LIQUID_GLASS_THEMES['neutral-gray'];
        const created = formatCustomDate(custom.createdAt);
        const customSwatches: [string, string, string] = [
          custom.ui.accent ?? base.accentPrimary,
          custom.ui.canvas ?? base.canvas,
          base.accentSecondary,
        ];
        return {
          key: `custom:${custom.id}`,
          id: custom.id,
          kind: 'custom',
          name: custom.name,
          subtitle: `Variante de ${base.name}`,
          description: `Thème personnel basé sur ${base.name}${created ? `, enregistré le ${created}` : ''}. Il reste sur cet appareil.`,
          badge: 'Personnel',
          swatches: customSwatches,
          definition: base,
          baseThemeId: base.id,
          baseName: base.name,
        };
      });
  }, [account?.customThemes]);

  const allCards = useMemo(
    () => [...builtinCards, ...customCards],
    [builtinCards, customCards],
  );

  const counts = useMemo(
    () => ({
      all: allCards.length,
      neutral: allCards.filter((card) => isNeutralTheme(card.definition)).length,
      glass: allCards.filter((card) => !isNeutralTheme(card.definition)).length,
      custom: allCards.filter((card) => card.kind === 'custom').length,
    }),
    [allCards],
  );

  const filteredThemes = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('fr-FR');
    return allCards.filter((card) => {
      const matchesFilter =
        filter === 'all'
          ? true
          : filter === 'custom'
            ? card.kind === 'custom'
            : filter === 'neutral'
              ? isNeutralTheme(card.definition)
              : !isNeutralTheme(card.definition);
      if (!matchesFilter) return false;
      if (!normalizedQuery) return true;
      const haystack = [
        card.name,
        card.subtitle,
        card.description,
        card.badge,
        card.baseName,
        card.kind === 'custom' ? 'personnel privé local' : 'intégré',
      ]
        .join(' ')
        .toLocaleLowerCase('fr-FR');
      return haystack.includes(normalizedQuery);
    });
  }, [allCards, filter, query]);

  const handleSelect = (card: ThemeCardModel) => {
    if (!canApplyLocally || selectedThemeId === card.id) return;
    selectAccountTheme(card.id);
  };

  const handleDuplicate = (card: ThemeCardModel) => {
    if (!canApplyLocally) return;
    duplicateTheme(card.id);
  };

  return (
    <div className="space-y-5">
      <ControlPageHeader
        title="Thèmes & apparence"
        description="Neutral Gray est le thème par défaut. Les thèmes Liquid Glass sont conservés avec leurs réglages de verre et de reflets. La sélection et la duplication sont réelles pour ce compte local ; la publication et les portées attendent le serveur."
        aside={
          <>
            <StatusPill tone="local">{visibleThemes.length} thèmes intégrés</StatusPill>
            <StatusPill tone="pending">Publication serveur en attente</StatusPill>
          </>
        }
      />

      <LocalPreviewNotice>
        La sélection et la duplication ci-dessous sont enregistrées sur cet appareil, pour le compte
        courant. La publication, l’archivage, les portées et l’attribution aux rôles restent des actions
        serveur non disponibles.
      </LocalPreviewNotice>

      <Panel
        title="Thème effectif"
        description="Le thème réellement appliqué à ce compte local, avec sa famille et son état de sélection."
        actions={<StatusPill tone="local">Sélection locale active</StatusPill>}
      >
        <div className="flex flex-wrap items-center gap-4">
          <div
            className="h-24 w-36 shrink-0 overflow-hidden rounded-xl border border-white/15"
            style={{ backgroundColor: effectiveTheme.canvas }}
          >
            <div
              className="m-3 rounded-lg border p-3"
              style={{
                backgroundColor: effectiveDefinition.surface,
                borderColor: effectiveTheme.border,
                color: effectiveDefinition.textPrimary,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="h-1.5 w-10 rounded-full"
                  style={{ backgroundColor: effectiveTheme.accent }}
                />
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: effectiveDefinition.textMuted }}
                />
              </div>
              <div
                className="mt-3 h-1.5 w-16 rounded-full"
                style={{ backgroundColor: effectiveDefinition.textSecondary, opacity: 0.65 }}
              />
              <div
                className="mt-1.5 h-1 w-12 rounded-full"
                style={{ backgroundColor: effectiveDefinition.textMuted, opacity: 0.5 }}
              />
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
              {accountLabel}
            </p>
            <h3 className="mt-0.5 text-lg font-semibold text-ink-primary">{effectiveName}</h3>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-secondary">
              {selectedCustom
                ? `Thème personnel basé sur ${effectiveDefinition.name}. Il est choisi par ce compte et reste sur cet appareil.`
                : effectiveDefinition.description}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <StatusPill>{selectedCustom ? 'Thème personnel' : familyLabel(effectiveDefinition)}</StatusPill>
              <StatusPill tone="neutral">
                {selectedCustom ? `Base : ${effectiveDefinition.name}` : effectiveDefinition.badge}
              </StatusPill>
              <StatusPill tone="local">Appliqué localement</StatusPill>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {[effectiveTheme.accent, effectiveDefinition.accentSecondary, effectiveTheme.canvas].map((color) => (
              <span
                key={color}
                className="h-8 w-8 rounded-lg border border-white/20"
                style={{ backgroundColor: color }}
                title={color}
              />
            ))}
          </div>
        </div>
        <p className="mt-4 text-[11px] leading-relaxed text-ink-muted">
          Neutral Gray reste le thème de secours. Les huit thèmes Liquid Glass conservent leurs réglages
          optiques existants ; la préférence personnelle est la seule règle de priorité appliquée
          localement aujourd’hui.
        </p>
      </Panel>

      <Panel
        title="Galerie des thèmes"
        description="Les thèmes intégrés et les thèmes personnels de ce compte. Un thème personnel n’est pas publié et ne quitte pas cet appareil."
        actions={
          <>
            <StatusPill tone="local">{counts.custom} personnel(s)</StatusPill>
            <button
              type="button"
              onClick={() => setCreatorOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-accent-contrast transition-opacity hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              Créer un thème
            </button>
            <Link
              to="/settings"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
            >
              <Palette className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Éditeur local
            </Link>
          </>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-sm">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              strokeWidth={1.8}
              aria-hidden="true"
            />
            <label htmlFor="control-theme-search" className="sr-only">
              Rechercher un thème
            </label>
            <input
              id="control-theme-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Rechercher un nom, une famille, un badge…"
              className="w-full rounded-lg border border-white/12 bg-black/20 py-2 pl-9 pr-9 text-xs text-ink-primary placeholder:text-ink-muted focus:border-white/30 focus:outline-none focus:ring-2 focus:ring-white/10"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Effacer la recherche"
                className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div role="group" aria-label="Filtrer les thèmes" className="flex flex-wrap gap-1.5">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                aria-pressed={filter === item.id}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  filter === item.id
                    ? 'border-white/20 bg-white/[0.11] text-ink-primary'
                    : 'border-white/10 text-ink-secondary hover:bg-white/[0.05] hover:text-ink-primary'
                }`}
              >
                {item.label} ({counts[item.id]})
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="text-[11px] text-ink-muted" aria-live="polite">
            {filteredThemes.length} thème(s) affiché(s) sur {allCards.length}.
          </p>
          <p className="hidden text-[10px] uppercase tracking-widest text-ink-muted sm:block">
            Sélection réelle · compte local
          </p>
        </div>

        {filteredThemes.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              title="Aucun thème ne correspond"
              description="Modifie la recherche ou le filtre. Les thèmes intégrés restent toujours disponibles; les thèmes personnels dépendent du compte courant."
            />
          </div>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filteredThemes.map((card) => {
              const isCurrent = selectedThemeId === card.id;
              const headingId = `theme-heading-${card.kind}-${card.id}`;
              const previewTheme = card.definition;
              return (
                <article
                  key={card.key}
                  aria-labelledby={headingId}
                  className={`flex h-full flex-col rounded-xl border p-3 transition-colors ${
                    isCurrent
                      ? 'border-accent/50 bg-white/[0.06]'
                      : 'border-white/10 bg-black/15 hover:border-white/20'
                  }`}
                >
                  <div
                    className="relative h-24 overflow-hidden rounded-lg border border-white/10"
                    style={{ backgroundColor: previewTheme.canvas }}
                  >
                    <div
                      className="absolute inset-0 opacity-70"
                      style={{
                        background: `radial-gradient(circle at 82% 0%, ${previewTheme.orbPrimary}, transparent 58%)`,
                      }}
                    />
                    <div
                      className="relative flex h-full flex-col justify-end p-3"
                      style={{ color: previewTheme.textPrimary }}
                    >
                      <div className="mb-2 flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: previewTheme.accentPrimary }}
                        />
                        <span
                          className="h-1.5 w-8 rounded-full"
                          style={{ backgroundColor: previewTheme.accentSecondary, opacity: 0.8 }}
                        />
                      </div>
                      <div
                        className="h-1.5 w-2/3 rounded-full"
                        style={{ backgroundColor: previewTheme.accentPrimary, opacity: 0.9 }}
                      />
                      <div
                        className="mt-1.5 h-1 w-1/2 rounded-full"
                        style={{ backgroundColor: previewTheme.textMuted, opacity: 0.55 }}
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 id={headingId} className="truncate text-sm font-semibold text-ink-primary">
                        {card.name}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-ink-muted">{card.subtitle}</p>
                    </div>
                    {isCurrent ? (
                      <StatusPill tone="local">Actuel</StatusPill>
                    ) : (
                      <StatusPill>{card.badge}</StatusPill>
                    )}
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-ink-secondary">{card.description}</p>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {card.swatches.map((color) => (
                      <span
                        key={color}
                        className="h-5 w-5 rounded-md border border-white/20"
                        style={{ backgroundColor: color }}
                        title={color}
                      />
                    ))}
                    <span className="ml-0.5 text-[10px] uppercase tracking-widest text-ink-muted">
                      {card.kind === 'custom' ? `Base ${card.baseName}` : familyLabel(previewTheme)}
                    </span>
                  </div>

                  <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-white/[0.08] pt-3">
                    <button
                      type="button"
                      onClick={() => handleSelect(card)}
                      disabled={isCurrent || !canApplyLocally}
                      aria-pressed={isCurrent}
                      aria-label={
                        isCurrent ? `Thème ${card.name} sélectionné` : `Utiliser le thème ${card.name}`
                      }
                      title={
                        !account
                          ? 'Le compte local se prépare.'
                          : isCurrent
                            ? 'Ce thème est déjà sélectionné.'
                            : 'Appliquer à ce compte local.'
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                        isCurrent
                          ? 'border border-emerald-300/20 bg-emerald-300/[0.08] text-emerald-100'
                          : 'border border-white/12 bg-white/[0.05] text-ink-secondary hover:bg-white/[0.1] hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-50'
                      }`}
                    >
                      {isCurrent ? (
                        <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                      ) : (
                        <Palette className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                      )}
                      {isCurrent ? 'Sélectionné' : 'Utiliser'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(card)}
                      disabled={!canApplyLocally}
                      aria-label={`Dupliquer le thème ${card.name}`}
                      title={
                        !account
                          ? 'Le compte local se prépare.'
                          : 'Créer une copie personnelle sur cet appareil.'
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-white/[0.06] hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                      Dupliquer
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          title="Priorité des thèmes"
          description="Ordre prévu pour le futur serveur. Aujourd’hui, seule la préférence personnelle locale est appliquée."
          actions={<ServerOnlyBadge />}
        >
          <ol className="space-y-2">
            {THEME_PRIORITY.map((priority) => (
              <li
                key={priority.id}
                className="flex gap-3 rounded-xl border border-white/10 bg-black/15 p-3"
              >
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/12 bg-white/[0.04] text-[11px] font-semibold text-ink-secondary">
                  {priority.level}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-xs font-semibold text-ink-primary">{priority.label}</p>
                    <StatusPill tone={priority.id === 'personal' ? 'local' : 'pending'}>
                      {priority.id === 'personal' ? 'Local' : 'Serveur'}
                    </StatusPill>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                    {priority.description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-[11px] leading-relaxed text-ink-muted">
            Le thème obligatoire et le thème de rôle ne peuvent pas encore être imposés. Le thème global de
            secours est Neutral Gray ; un thème personnel ne remplace jamais une règle obligatoire côté
            serveur.
          </p>
        </Panel>

        <Panel
          title="Portées et confidentialité"
          description="Une portée sera vérifiée côté serveur avant l’envoi de la liste des thèmes."
          actions={<ServerOnlyBadge />}
        >
          <div className="space-y-2">
            {THEME_SCOPES.map((scope) => {
              const Icon = SCOPE_ICONS[scope.id];
              return (
                <div
                  key={scope.id}
                  className="flex items-start gap-2.5 rounded-lg border border-white/10 bg-black/15 p-2.5"
                >
                  <Icon
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-medium text-ink-primary">{scope.label}</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                      {scope.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-3 space-y-2.5">
            <SecurityLine>
              Un thème privé ne doit jamais être exposé à un compte non autorisé. Le serveur filtrera la liste
              selon le compte et son rôle avant de l’appliquer.
            </SecurityLine>
            <InfoLine>
              Le serveur validera les couleurs, polices et ombres des thèmes et refusera les valeurs CSS
              actives ou dangereuses. Aucun champ CSS libre n’est proposé dans cet aperçu.
            </InfoLine>
          </div>
        </Panel>
      </div>

      <Panel
        title="Publication et administration"
        description="Créer pour le serveur, publier, archiver ou attribuer un thème exige le serveur central et une permission d’administration vérifiée avant la route."
      >
        <ServerPendingNotice compact title="Publication serveur en attente">
          Le serveur central n’est pas encore disponible. Ces boutons restent désactivés pour éviter un faux
          contrôle : aucune publication, aucun archivage et aucune attribution de rôle n’est simulée.
        </ServerPendingNotice>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <PendingAction label="Créer côté serveur" hint="" />
          <PendingAction label="Publier" hint="" />
          <PendingAction label="Archiver" hint="" />
          <PendingAction label="Attribuer à un rôle" hint="" />
          <PendingAction label="Définir obligatoire" hint="" />
          <PendingAction label="Gérer les portées" hint="" />
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-ink-muted">
          Quand le serveur existera, chaque action sera protégée par une permission, vérifiée avant la route
          concernée, puis enregistrée dans l’audit.
        </p>
      </Panel>

      <Panel
        title="Éditeur local"
        description="Créer ou modifier un thème personnel avec l’éditeur existant. Ces thèmes restent sur cet appareil et ne sont pas publiés."
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="max-w-2xl">
            <p className="text-xs leading-relaxed text-ink-secondary">
              L’éditeur local permet de modifier les couleurs et la disposition, puis d’enregistrer un thème
              personnel. La duplication ci-dessus crée aussi une copie réelle de n’importe quel thème
              intégré ou personnel.
            </p>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">
              Aucun thème local n’est présenté comme publié. Les réglages Liquid Glass existants continuent de
              s’appliquer aux thèmes en verre.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreatorOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
          >
            <Palette className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            Créer un thème
          </button>
        </div>
      </Panel>

      <ThemePromptDialog open={creatorOpen} onClose={() => setCreatorOpen(false)} />
    </div>
  );
}
