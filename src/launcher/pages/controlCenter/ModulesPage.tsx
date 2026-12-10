import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Boxes,
  Check,
  ChevronRight,
  History,
  Library,
  Palette,
  Search,
  Settings,
  Store,
  TrendingUp,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  CONTROL_MODULES,
  MODULE_CATEGORIES,
  type ControlModuleDefinition,
  type ModuleAvailability,
  type ModuleCategory,
} from '@/launcher/controlCenter/model';
import {
  ControlPageHeader,
  EmptyState,
  InfoLine,
  PendingAction,
  PreviewBadge,
  ReadOnlyField,
  SecurityLine,
  ServerPendingNotice,
  StatusPill,
} from './components';

const CATEGORY_ICONS: Record<ModuleCategory, LucideIcon> = {
  Catalogue: Library,
  Progression: TrendingUp,
  Social: Users,
  Création: Store,
  Système: Settings,
  Personnalisation: Palette,
};

const AVAILABILITY_META: Record<
  ModuleAvailability,
  { label: string; detail: string; tone: 'local' | 'neutral' }
> = {
  local: {
    label: 'Données locales',
    detail: 'Calculées avec les données réelles de cet appareil.',
    tone: 'local',
  },
  reference: {
    label: 'Données serveur',
    detail: 'Page accessible ; ses données viendront du serveur central.',
    tone: 'neutral',
  },
};

const SCOPE_LABELS: Record<ControlModuleDefinition['scope'], string> = {
  public: 'Publique',
  role: 'Rôles autorisés',
  user: 'Comptes autorisés',
  private: 'Privé',
};

const AVAILABILITY_FILTERS: { value: ModuleAvailability | 'all'; label: string }[] = [
  { value: 'all', label: 'Toutes' },
  { value: 'local', label: 'Données locales' },
  { value: 'reference', label: 'Données serveur' },
];

function configEntries(module: ControlModuleDefinition): [string, string][] {
  return Object.entries(module.config).map(([key, value]) => [key, String(value)]);
}

function Chip({ children, muted = false }: { children: string; muted?: boolean }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] ${
        muted
          ? 'border-white/10 bg-black/20 text-ink-muted'
          : 'border-white/12 bg-white/[0.05] text-ink-secondary'
      }`}
    >
      {children}
    </span>
  );
}

export function ControlCenterModulesPage() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ModuleCategory | 'all'>('all');
  const [availability, setAvailability] = useState<ModuleAvailability | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string>('library');

  const modules = CONTROL_MODULES;
  const activeCount = modules.filter((module) => module.enabled).length;
  const localCount = modules.filter((module) => module.availability === 'local').length;
  const localPageCount = modules.filter((module) => module.localRoute !== null).length;

  const filtered = useMemo(() => {
    const search = query.trim().toLocaleLowerCase('fr-FR');
    return modules.filter((module) => {
      if (category !== 'all' && module.category !== category) return false;
      if (availability !== 'all' && module.availability !== availability) return false;
      if (!search) return true;
      return `${module.name} ${module.id} ${module.description} ${module.category}`
        .toLocaleLowerCase('fr-FR')
        .includes(search);
    });
  }, [modules, query, category, availability]);

  const selected = modules.find((module) => module.id === selectedId) ?? modules[0];
  const selectedMeta = AVAILABILITY_META[selected.availability];
  const selectedConfig = configEntries(selected);
  const filtersActive = query.trim() !== '' || category !== 'all' || availability !== 'all';

  const resetFilters = () => {
    setQuery('');
    setCategory('all');
    setAvailability('all');
  };

  return (
    <div className="space-y-5">
      <ControlPageHeader
        title="Modules"
        description="Registre des modules de la plateforme. Tous les modules ont une page. Les modules locaux affichent les données réelles de cet appareil. Les modules serveur affichent leurs tableaux vides tant que le serveur central n’existe pas."
        aside={
          <>
            <StatusPill tone="local">{activeCount} modules actifs</StatusPill>
            <PreviewBadge />
          </>
        }
      />

      <div data-guide="modules-header" className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-white/10 bg-black/15 px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">Enregistrés</p>
          <p className="mt-1 text-xl font-semibold text-ink-primary">{modules.length}</p>
          <p className="text-[11px] text-ink-muted">Définitions locales, sans exécution.</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/15 px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">Actifs</p>
          <p className="mt-1 text-xl font-semibold text-ink-primary">{activeCount}</p>
          <p className="text-[11px] text-ink-muted">Toutes les pages sont accessibles.</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/15 px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">Données locales</p>
          <p className="mt-1 text-xl font-semibold text-ink-primary">{localCount}</p>
          <p className="text-[11px] text-ink-muted">
            {localPageCount} page{localPageCount > 1 ? 's' : ''} native{localPageCount > 1 ? 's' : ''}.
          </p>
        </div>
      </div>

      <ServerPendingNotice compact title="Tous les modules sont accessibles">
        Les modules locaux calculent leurs valeurs avec les jeux, le profil et les réglages de cet appareil.
        Les modules web affichent un tableau vide, car le serveur central n’est pas connecté. Aucune valeur
        serveur n’est inventée.
      </ServerPendingNotice>

      <section aria-labelledby="module-filtres" className="space-y-3">
        <h3 id="module-filtres" className="sr-only">
          Rechercher et filtrer les modules
        </h3>
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              strokeWidth={1.8}
              aria-hidden="true"
            />
            <input
              id="module-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Rechercher par nom, identifiant ou description…"
              aria-label="Rechercher un module"
              className="w-full rounded-lg border border-white/12 bg-black/20 py-2 pl-9 pr-9 text-sm text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Effacer la recherche"
                className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-ink-muted hover:bg-white/[0.08] hover:text-ink-primary"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              </button>
            ) : null}
          </div>
          {filtersActive ? (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Réinitialiser les filtres
            </button>
          ) : null}
        </div>

        <div className="space-y-2">
          <div className="flex gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label="Filtrer par catégorie">
            <button
              type="button"
              aria-pressed={category === 'all'}
              onClick={() => setCategory('all')}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors ${
                category === 'all'
                  ? 'border-white/25 bg-white/[0.12] text-ink-primary'
                  : 'border-white/10 text-ink-secondary hover:bg-white/[0.05] hover:text-ink-primary'
              }`}
            >
              Toutes les catégories
            </button>
            {MODULE_CATEGORIES.map((item) => {
              const Icon = CATEGORY_ICONS[item];
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={category === item}
                  onClick={() => setCategory(item)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors ${
                    category === item
                      ? 'border-white/25 bg-white/[0.12] text-ink-primary'
                      : 'border-white/10 text-ink-secondary hover:bg-white/[0.05] hover:text-ink-primary'
                  }`}
                >
                  <Icon className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                  {item}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrer par disponibilité">
            <span className="mr-1 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
              Disponibilité
            </span>
            {AVAILABILITY_FILTERS.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={availability === item.value}
                onClick={() => setAvailability(item.value)}
                className={`rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors ${
                  availability === item.value
                    ? 'border-white/25 bg-white/[0.12] text-ink-primary'
                    : 'border-white/10 text-ink-secondary hover:bg-white/[0.05] hover:text-ink-primary'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <p className="text-[11px] text-ink-muted" aria-live="polite">
          {filtered.length} module{filtered.length > 1 ? 's' : ''} affiché{filtered.length > 1 ? 's' : ''} sur{' '}
          {modules.length}.
        </p>
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]">
        <div className="space-y-2">
          {filtered.length === 0 ? (
            <>
              <EmptyState
                title="Aucun module ne correspond"
                description="La recherche ou les filtres ne trouvent aucune définition. Aucun résultat n'est inventé."
              />
              <div className="text-center">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
                >
                  Réinitialiser les filtres
                </button>
              </div>
            </>
          ) : (
            <ul className="space-y-2" aria-label="Modules enregistrés">
              {filtered.map((module) => {
                const Icon = CATEGORY_ICONS[module.category];
                const meta = AVAILABILITY_META[module.availability];
                const isSelected = module.id === selected.id;
                return (
                  <li key={module.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(module.id)}
                      aria-pressed={isSelected}
                      className={`w-full rounded-xl border p-4 text-left transition-colors ${
                        isSelected
                          ? 'border-accent/45 bg-white/[0.09]'
                          : 'border-white/10 bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-black/25 text-ink-secondary">
                          <Icon className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-ink-primary">{module.name}</span>
                            <span className="font-mono text-[10px] text-ink-muted">{module.id}</span>
                            <StatusPill tone="local">Actif</StatusPill>
                          </span>
                          <span className="mt-1 block text-xs leading-relaxed text-ink-secondary">
                            {module.description}
                          </span>
                          <span className="mt-2 flex flex-wrap items-center gap-1.5">
                            <StatusPill tone={meta.tone}>{meta.label}</StatusPill>
                            <span className="text-[10px] text-ink-muted">{module.category}</span>
                            <span className="text-[10px] text-ink-muted">v{module.version}</span>
                            {module.localRoute ? (
                              <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-100/80">
                                <Check className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                                Page native
                              </span>
                            ) : null}
                          </span>
                        </span>
                        <ChevronRight
                          className={`mt-1 h-4 w-4 shrink-0 ${isSelected ? 'text-ink-primary' : 'text-ink-muted'}`}
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <aside
          aria-labelledby="module-detail-title"
          className="rounded-2xl border border-white/12 bg-white/[0.04] p-5 lg:sticky lg:top-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
                {selected.category} · v{selected.version}
              </p>
              <h3 id="module-detail-title" className="mt-1 text-lg font-semibold text-ink-primary">
                {selected.name}
              </h3>
            </div>
            <StatusPill tone="local">Actif</StatusPill>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-ink-secondary">{selected.description}</p>

          <div className="mt-3 flex flex-wrap gap-1.5">
            <StatusPill tone={selectedMeta.tone}>{selectedMeta.label}</StatusPill>
            <Chip muted>{selected.id}</Chip>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">{selectedMeta.detail}</p>

          <dl className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
            <ReadOnlyField
              label="État du module"
              value="Actif"
              hint="La page du module est accessible dans le launcher."
            />
            <ReadOnlyField
              label="Source des données"
              value={selected.availability === 'local' ? 'Locale' : 'Serveur central'}
              hint={
                selected.availability === 'local'
                  ? 'Données réelles de cet appareil.'
                  : 'Serveur non connecté : les tableaux restent vides.'
              }
            />
            <ReadOnlyField
              label="Portée prévue"
              value={SCOPE_LABELS[selected.scope]}
              hint="Sera appliquée par le serveur avant les routes."
            />
            <ReadOnlyField
              label="Rôles autorisés"
              value="Aucun rôle configuré"
              hint="Configuration serveur indisponible."
            />
            <ReadOnlyField
              label="Permissions requises"
              value={
                selected.permissions.length > 0 ? (
                  <span className="flex flex-wrap gap-1">
                    {selected.permissions.map((permission) => (
                      <Chip key={permission}>{permission}</Chip>
                    ))}
                  </span>
                ) : (
                  'Aucune'
                )
              }
            />
            <ReadOnlyField
              label="Dépendances"
              value={
                selected.dependencies.length > 0 ? (
                  <span className="flex flex-wrap gap-1">
                    {selected.dependencies.map((dependency) => (
                      <Chip key={dependency}>{dependency}</Chip>
                    ))}
                  </span>
                ) : (
                  'Aucune'
                )
              }
              hint="Une dépendance manquante empêchera l'activation côté serveur."
            />
            <ReadOnlyField
              label="Configuration"
              value={
                selectedConfig.length > 0 ? (
                  <span className="flex flex-col gap-1">
                    {selectedConfig.map(([key, value]) => (
                      <span key={key} className="flex items-center justify-between gap-3">
                        <span className="font-mono text-[10px] text-ink-muted">{key}</span>
                        <span className="text-xs text-ink-primary">{value}</span>
                      </span>
                    ))}
                  </span>
                ) : (
                  'Aucune configuration'
                )
              }
            />
            <ReadOnlyField
              label="Page locale"
              value={
                selected.localRoute ? (
                  <Link
                    to={selected.localRoute}
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-100 hover:underline"
                  >
                    Ouvrir {selected.localRoute}
                    <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  </Link>
                ) : (
                  'Aucune page locale'
                )
              }
              hint={
                selected.localRoute
                  ? "Cette page existe déjà dans le launcher natif, indépendamment de l'activation du module."
                  : 'La page sera fournie par le serveur et le client mis à jour.'
              }
            />
          </dl>

          <div className="mt-4 border-t border-white/10 pt-4">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
              Actions serveur
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
              <Link
                to={`/control-center/modules/${selected.id}`}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
              >
                Ouvrir la page du module
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              </Link>
              <PendingAction label="Configurer la portée et les rôles" />
              <PendingAction label="Masquer dans la navigation" />
            </div>
            <div className="mt-3 space-y-2">
              <InfoLine>
                Tous les modules sont actifs. Les modules locaux affichent de vraies données de cet appareil.
                Les modules serveur affichent un tableau vide et la mention « impossible de récupérer » tant
                que le serveur central n’existe pas.
              </InfoLine>
              <SecurityLine>
                Aucun ancien contrôle d'accès simulé n'est réutilisé ici. Les actions resteront refusées tant que
                la permission serveur correspondante n'existe pas.
              </SecurityLine>
            </div>
          </div>
        </aside>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-white/12 bg-white/[0.03] p-5">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-black/25 text-ink-secondary">
              <Boxes className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-ink-primary">Enregistrer un futur module</h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                Un futur module sera ajouté comme définition sans page : nom, description, portée, permissions
                et dépendances. Aucun code arbitraire ne sera chargé.
              </p>
            </div>
          </div>
          <div className="mt-4">
            <PendingAction label="Enregistrer une métadonnée" />
          </div>
        </section>

        <section className="rounded-2xl border border-white/12 bg-white/[0.03] p-5">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-black/25 text-ink-secondary">
              <History className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-ink-primary">Historique et réinitialisation</h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                Les changements de configuration seront enregistrés dans un historique serveur avec leur auteur.
                Une réinitialisation explicite sera auditée.
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <PendingAction label="Réinitialiser l'historique" />
            <StatusPill tone="neutral">Aucun historique local</StatusPill>
          </div>
        </section>
      </div>
    </div>
  );
}
