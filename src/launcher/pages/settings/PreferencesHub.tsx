import { useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Accessibility,
  AlertTriangle,
  Check,
  Database,
  Download,
  Gauge,
  LayoutDashboard,
  Library,
  Radar,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
  Sparkles,
  TrendingUp,
  Upload,
} from 'lucide-react';
import {
  DEFAULT_PREFERENCES,
  computeStreak,
  flameLevel,
  FLAME_LABELS,
  mergePreferences,
  usePreferences,
  usePreferencesStore,
  type Density,
  type LauncherPreferences,
  type LibraryView,
  type PreferenceSection,
  type StudioPreset,
  type UpdateChannel,
} from '@/launcher/preferences';

type SectionId = PreferenceSection | 'data';

const SECTIONS: { id: SectionId; label: string; icon: typeof Library }[] = [
  { id: 'library', label: 'Bibliothèque', icon: Library },
  { id: 'scan', label: 'Scan', icon: Radar },
  { id: 'launch', label: 'Lancement', icon: Rocket },
  { id: 'appearance', label: 'Interface', icon: LayoutDashboard },
  { id: 'studio', label: 'Studio', icon: Sparkles },
  { id: 'progress', label: 'Progression', icon: TrendingUp },
  { id: 'updates', label: 'Mises à jour', icon: RefreshCw },
  { id: 'performance', label: 'Performance', icon: Gauge },
  { id: 'accessibility', label: 'Accessibilité', icon: Accessibility },
  { id: 'data', label: 'Données', icon: Database },
];

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function SettingRow({
  title,
  description,
  keywords = '',
  query,
  children,
}: {
  title: string;
  description?: string;
  keywords?: string;
  query: string;
  children: ReactNode;
}) {
  if (query) {
    const haystack = normalize(`${title} ${description ?? ''} ${keywords}`);
    if (!haystack.includes(normalize(query))) return null;
  }
  return (
    <div className="flex flex-col gap-2 border-b border-white/[0.06] py-3 last:border-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink-primary">{title}</p>
        {description ? (
          <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">{description}</p>
        ) : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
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
  );
}

function RangeField({
  label,
  value,
  min,
  max,
  step,
  unit,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <label className={`block w-full sm:w-64 ${disabled ? 'opacity-50' : ''}`}>
      <span className="mb-1 flex items-center justify-between gap-2 text-[11px] font-medium text-ink-secondary">
        {label}
        <span className="tabular-nums text-ink-muted">
          {value}
          {unit ?? ''}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-[var(--accent-primary)]"
        aria-label={label}
      />
    </label>
  );
}

function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <select
      value={value}
      aria-label={label}
      onChange={(event) => onChange(event.target.value as T)}
      className="w-full rounded-lg border border-white/12 bg-base px-3 py-2 text-sm text-ink-primary outline-none focus:border-accent/60 sm:w-64"
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

function TextField({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      type="text"
      value={value}
      placeholder={placeholder}
      aria-label={label}
      onChange={(event) => onChange(event.target.value)}
      className="w-full rounded-lg border border-white/12 bg-black/20 px-3 py-2 text-sm text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60 sm:w-64"
    />
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex items-center gap-2">
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        aria-label={label}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (Number.isFinite(next)) onChange(Math.min(max, Math.max(min, next)));
        }}
        className="w-24 rounded-lg border border-white/12 bg-black/20 px-3 py-2 text-sm text-ink-primary outline-none focus:border-accent/60"
      />
      {unit ? <span className="text-xs text-ink-muted">{unit}</span> : null}
    </label>
  );
}

function SectionCard({
  id,
  title,
  description,
  children,
  onReset,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
  onReset?: () => void;
}) {
  return (
    <section
      id={`settings-${id}`}
      className="rounded-2xl border border-white/10 bg-white/[0.03] p-5"
      aria-labelledby={`settings-${id}-title`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`settings-${id}-title`} className="text-sm font-semibold text-ink-primary">
            {title}
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-secondary">{description}</p>
        </div>
        {onReset ? (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-white/[0.06] hover:text-ink-primary"
          >
            <RotateCcw className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
            Réinitialiser
          </button>
        ) : null}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}

export function PreferencesHub() {
  const preferences = usePreferences();
  const update = usePreferencesStore((state) => state.update);
  const updateData = usePreferencesStore((state) => state.updateData);
  const resetSection = usePreferencesStore((state) => state.resetSection);
  const resetAll = usePreferencesStore((state) => state.resetAll);
  const [search, setSearch] = useState('');
  const [activeSection, setActiveSection] = useState<SectionId>('library');
  const [folderDraft, setFolderDraft] = useState('');
  const [importMessage, setImportMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(
    null,
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const query = search.trim();
  const searching = query.length > 0;

  const streak = useMemo(
    () => computeStreak(preferences.data.activityDays),
    [preferences.data.activityDays],
  );

  const visibleSections = searching ? SECTIONS : SECTIONS.filter((s) => s.id === activeSection);

  const exportPreferences = () => {
    const payload = JSON.stringify(
      { exportedAt: new Date().toISOString(), preferences },
      null,
      2,
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'game-launcher-reglages.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setImportMessage({ tone: 'ok', text: 'Réglages exportés dans un fichier JSON.' });
  };

  const importPreferences = async (file: File) => {
    setImportMessage(null);
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Le fichier ne contient pas un objet de réglages.');
      }
      const candidate =
        'preferences' in parsed && parsed.preferences && typeof parsed.preferences === 'object'
          ? (parsed.preferences as Partial<LauncherPreferences>)
          : (parsed as Partial<LauncherPreferences>);
      const knownSections = SECTIONS.filter((section) => section.id !== 'data').map((s) => s.id);
      if (!knownSections.some((section) => section in candidate)) {
        throw new Error('Aucune section de réglages reconnue dans ce fichier.');
      }
      usePreferencesStore.setState({ preferences: mergePreferences(candidate) });
      setImportMessage({ tone: 'ok', text: 'Réglages importés et appliqués.' });
    } catch (error) {
      setImportMessage({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Import impossible : fichier illisible.',
      });
    }
  };

  const addFolder = () => {
    const clean = folderDraft.trim();
    if (!clean) return;
    if (preferences.scan.extraFolders.includes(clean)) {
      setFolderDraft('');
      return;
    }
    update('scan', { extraFolders: [...preferences.scan.extraFolders, clean] });
    setFolderDraft('');
  };

  const resetData = () => {
    updateData({ collections: [], scanLog: [], sessions: [], lastSession: null, activityDays: [] });
    setImportMessage({ tone: 'ok', text: 'Données locales des réglages effacées.' });
  };

  const defaultsCount = (() => {
    let count = 0;
    for (const section of SECTIONS) {
      if (section.id === 'data') continue;
      const current = preferences[section.id] as Record<string, unknown>;
      const base = DEFAULT_PREFERENCES[section.id] as Record<string, unknown>;
      for (const key of Object.keys(base)) {
        if (JSON.stringify(current[key]) !== JSON.stringify(base[key])) count += 1;
      }
    }
    return count;
  })();

  return (
    <section className="rounded-2xl border border-white/12 bg-white/[0.025] p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink-primary">Personnalisation totale</h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-secondary">
            Chaque réglage ci-dessous est enregistré sur cet appareil et s’applique tout de suite.
            {defaultsCount > 0
              ? ` ${defaultsCount} valeur(s) diffèrent des réglages d’origine.`
              : ' Toutes les valeurs sont celles d’origine.'}
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-ink-muted"
            strokeWidth={1.8}
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Chercher un réglage…"
            aria-label="Chercher un réglage"
            className="w-full rounded-lg border border-white/12 bg-black/20 py-2 pl-8 pr-3 text-sm text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Sections de réglages">
        {SECTIONS.map((section) => {
          const Icon = section.icon;
          const active = !searching && section.id === activeSection;
          return (
            <button
              key={section.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSearch('');
                setActiveSection(section.id);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'border-accent/50 bg-accent/15 text-accent'
                  : 'border-white/10 bg-white/[0.03] text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary'
              }`}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              {section.label}
            </button>
          );
        })}
      </div>

      <div className="mt-4 space-y-4">
        {visibleSections.map((section) => {
          switch (section.id) {
            case 'library':
              return (
                <SectionCard
                  key={section.id}
                  id="library"
                  title="Bibliothèque"
                  description="Affichage des jeux, favoris et collections. Ces choix changent la page « Ma bibliothèque »."
                  onReset={() => resetSection('library')}
                >
                  <SettingRow
                    title="Affichage"
                    description="Grille de jaquettes ou liste compacte avec une ligne par jeu."
                    keywords="vue grille liste"
                    query={query}
                  >
                    <SelectField<LibraryView>
                      label="Affichage de la bibliothèque"
                      value={preferences.library.view}
                      options={[
                        { value: 'grid', label: 'Grille de jaquettes' },
                        { value: 'list', label: 'Liste compacte' },
                      ]}
                      onChange={(value) => update('library', { view: value })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Densité"
                    description="Espace entre les cartes et taille des informations."
                    keywords="espacement compact confortable"
                    query={query}
                  >
                    <SelectField<Density>
                      label="Densité"
                      value={preferences.library.density}
                      options={[
                        { value: 'compact', label: 'Compacte' },
                        { value: 'comfortable', label: 'Confortable' },
                        { value: 'spacious', label: 'Spacieuse' },
                      ]}
                      onChange={(value) => update('library', { density: value })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Favoris en premier"
                    description="Place les jeux marqués d’une étoile avant les autres."
                    keywords="favoris tri"
                    query={query}
                  >
                    <Toggle
                      label="Favoris en premier"
                      checked={preferences.library.favoritesFirst}
                      onChange={(checked) => update('library', { favoritesFirst: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Carte « Reprendre »"
                    description="Affiche le dernier jeu lancé en haut de l’accueil."
                    keywords="continuer reprise accueil"
                    query={query}
                  >
                    <Toggle
                      label="Carte Reprendre"
                      checked={preferences.library.continueCard}
                      onChange={(checked) => update('library', { continueCard: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Confirmer le retrait d’un jeu"
                    description="Demande une confirmation avant de retirer un jeu de la bibliothèque."
                    keywords="supprimer retirer confirmation"
                    query={query}
                  >
                    <Toggle
                      label="Confirmer le retrait"
                      checked={preferences.library.confirmRemove}
                      onChange={(checked) => update('library', { confirmRemove: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Afficher la plateforme"
                    description="Montre Windows, macOS, Linux, Android ou iOS sur chaque carte."
                    keywords="plateforme badge"
                    query={query}
                  >
                    <Toggle
                      label="Afficher la plateforme"
                      checked={preferences.library.showPlatform}
                      onChange={(checked) => update('library', { showPlatform: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Afficher le temps de jeu"
                    description="Montre le temps cumulé sous le titre du jeu."
                    keywords="temps jeu durée"
                    query={query}
                  >
                    <Toggle
                      label="Afficher le temps de jeu"
                      checked={preferences.library.showPlaytime}
                      onChange={(checked) => update('library', { showPlaytime: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Jeux chargés à la fois"
                    description="Nombre de cartes affichées avant le bouton « Charger plus ». Utile avec une grande bibliothèque."
                    keywords="performance pagination virtualisation"
                    query={query}
                  >
                    <NumberField
                      label="Jeux chargés à la fois"
                      value={preferences.library.pageSize}
                      min={12}
                      max={200}
                      step={12}
                      unit="jeux"
                      onChange={(value) => update('library', { pageSize: value })}
                    />
                  </SettingRow>
                </SectionCard>
              );

            case 'scan':
              return (
                <SectionCard
                  key={section.id}
                  id="scan"
                  title="Scan des jeux installés"
                  description="Le scan lit seulement les dossiers choisis. Les chemins et les résultats restent sur cet appareil."
                  onReset={() => resetSection('scan')}
                >
                  <SettingRow
                    title="Scan automatique au démarrage"
                    description="Cherche les jeux installés quand l’application s’ouvre. Le scan reste en arrière-plan."
                    keywords="automatique démarrage"
                    query={query}
                  >
                    <Toggle
                      label="Scan automatique au démarrage"
                      checked={preferences.scan.autoOnStart}
                      onChange={(checked) => update('scan', { autoOnStart: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Réutiliser les résultats"
                    description="Garde les résultats du dernier scan pour éviter de relire tout le disque."
                    keywords="cache résultats rapide"
                    query={query}
                  >
                    <Toggle
                      label="Réutiliser les résultats du scan"
                      checked={preferences.scan.useCache}
                      onChange={(checked) => update('scan', { useCache: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Journal du scan"
                    description="Garde un résumé des douze derniers scans : jeux vus, trouvés et erreurs."
                    keywords="historique journal erreurs"
                    query={query}
                  >
                    <Toggle
                      label="Journal du scan"
                      checked={preferences.scan.journal}
                      onChange={(checked) => update('scan', { journal: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Inclure le dossier personnel"
                    description="Ajoute ton dossier utilisateur au scan. Désactive-le pour un scan plus rapide."
                    keywords="dossier personnel maison home"
                    query={query}
                  >
                    <Toggle
                      label="Inclure le dossier personnel"
                      checked={preferences.scan.includeHome}
                      onChange={(checked) => update('scan', { includeHome: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Durée maximale"
                    description="Le scan s’arrête proprement au bout de ce temps."
                    keywords="timeout durée limite"
                    query={query}
                  >
                    <NumberField
                      label="Durée maximale du scan"
                      value={preferences.scan.timeoutSec}
                      min={30}
                      max={600}
                      step={30}
                      unit="s"
                      onChange={(value) => update('scan', { timeoutSec: value })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Dossiers supplémentaires"
                    description="Les dossiers ajoutés ici sont pris en compte au prochain scan."
                    keywords="dossier chemin ajouter"
                    query={query}
                  >
                    <div className="w-full sm:w-80">
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={folderDraft}
                          onChange={(event) => setFolderDraft(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              addFolder();
                            }
                          }}
                          placeholder="/chemin/vers/mes/jeux"
                          aria-label="Dossier de jeux supplémentaire"
                          className="min-w-0 flex-1 rounded-lg border border-white/12 bg-black/20 px-2.5 py-1.5 text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
                        />
                        <button
                          type="button"
                          onClick={addFolder}
                          className="rounded-lg border border-white/14 bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-ink-primary hover:bg-white/[0.09]"
                        >
                          Ajouter
                        </button>
                      </div>
                      {preferences.scan.extraFolders.length > 0 ? (
                        <ul className="mt-2 flex flex-wrap gap-1.5">
                          {preferences.scan.extraFolders.map((folder) => (
                            <li
                              key={folder}
                              className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] text-ink-secondary"
                            >
                              <span className="truncate">{folder}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  update('scan', {
                                    extraFolders: preferences.scan.extraFolders.filter(
                                      (item) => item !== folder,
                                    ),
                                  })
                                }
                                aria-label={`Retirer ${folder}`}
                                className="text-ink-muted hover:text-ink-primary"
                              >
                                ×
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </SettingRow>
                </SectionCard>
              );

            case 'launch':
              return (
                <SectionCard
                  key={section.id}
                  id="launch"
                  title="Lancement des jeux"
                  description="Compte à rebours, file d’attente et reprise. Le launcher ne modifie jamais les fichiers du jeu."
                  onReset={() => resetSection('launch')}
                >
                  <SettingRow
                    title="Compte à rebours"
                    description="Laisse un court délai avant le lancement. Mets 0 pour lancer tout de suite."
                    keywords="délai compte à rebours"
                    query={query}
                  >
                    <RangeField
                      label="Compte à rebours"
                      value={preferences.launch.countdownSeconds}
                      min={0}
                      max={10}
                      step={1}
                      unit=" s"
                      onChange={(value) => update('launch', { countdownSeconds: value })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="File d’attente"
                    description="Lance les jeux demandés l’un après l’autre au lieu de tous en même temps."
                    keywords="file attente plusieurs"
                    query={query}
                  >
                    <Toggle
                      label="File d’attente de lancement"
                      checked={preferences.launch.queue}
                      onChange={(checked) => update('launch', { queue: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Reprendre après un arrêt brutal"
                    description="Propose de relancer le dernier jeu si l’application a été fermée sans passer par elle."
                    keywords="crash reprise session"
                    query={query}
                  >
                    <Toggle
                      label="Reprendre après un arrêt brutal"
                      checked={preferences.launch.resumeAfterCrash}
                      onChange={(checked) => update('launch', { resumeAfterCrash: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Lancement rapide au clavier"
                    description="Ctrl+K (ou Cmd+K) ouvre la recherche et lance le jeu avec Entrée."
                    keywords="clavier raccourci recherche rapide"
                    query={query}
                  >
                    <Toggle
                      label="Lancement rapide au clavier"
                      checked={preferences.launch.quickLaunch}
                      onChange={(checked) => update('launch', { quickLaunch: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Confirmer les scripts"
                    description="Demande une confirmation avant de lancer un fichier .sh, .bat ou .cmd."
                    keywords="script batch sécurité"
                    query={query}
                  >
                    <Toggle
                      label="Confirmer les scripts"
                      checked={preferences.launch.confirmScripts}
                      onChange={(checked) => update('launch', { confirmScripts: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Arguments par jeu"
                    description={
                      preferences.launch.argsByGame &&
                      Object.keys(preferences.launch.argsByGame).length > 0
                        ? `${Object.keys(preferences.launch.argsByGame).length} jeu(x) ont des arguments personnalisés. Ils se modifient depuis la fiche du jeu.`
                        : 'Aucun argument personnalisé. Les arguments se règlent depuis la fiche du jeu, pas ici.'
                    }
                    keywords="arguments options ligne de commande"
                    query={query}
                  >
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-ink-muted">
                      {Object.keys(preferences.launch.argsByGame).length} jeu(x)
                    </span>
                  </SettingRow>
                </SectionCard>
              );

            case 'appearance':
              return (
                <SectionCard
                  key={section.id}
                  id="appearance"
                  title="Interface et ambiance"
                  description="Mini-launcher, animations, fond réactif et mode salon. Ces réglages s’appliquent immédiatement."
                  onReset={() => resetSection('appearance')}
                >
                  <SettingRow
                    title="Mini-launcher"
                    description="Réduit la barre latérale et les marges pour laisser plus de place au contenu."
                    keywords="compact fenêtre réduite"
                    query={query}
                  >
                    <Toggle
                      label="Mini-launcher"
                      checked={preferences.appearance.miniMode}
                      onChange={(checked) => update('appearance', { miniMode: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Vitesse des animations"
                    description="Ralentit ou accélère les transitions décoratives."
                    keywords="animation vitesse mouvement"
                    query={query}
                  >
                    <RangeField
                      label="Vitesse des animations"
                      value={preferences.appearance.animationSpeed}
                      min={0.5}
                      max={2}
                      step={0.1}
                      unit="×"
                      onChange={(value) => update('appearance', { animationSpeed: value })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Fond réactif"
                    description="Le fond animé suit la couleur du thème et le mouvement de l’interface."
                    keywords="fond arrière plan animé"
                    query={query}
                  >
                    <Toggle
                      label="Fond réactif"
                      checked={preferences.appearance.reactiveBackground}
                      onChange={(checked) => update('appearance', { reactiveBackground: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Intensité du fond"
                    description="Règle la présence des vagues, halos et particules."
                    keywords="intensité fond vagues"
                    query={query}
                  >
                    <RangeField
                      label="Intensité du fond"
                      value={preferences.appearance.backgroundIntensity}
                      min={0}
                      max={100}
                      step={5}
                      unit=" %"
                      disabled={!preferences.appearance.reactiveBackground}
                      onChange={(value) => update('appearance', { backgroundIntensity: value })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Mode salon"
                    description="Affiche une grande horloge après un temps sans activité. Un clic ou une touche ramène au launcher."
                    keywords="économie écran veille horloge"
                    query={query}
                  >
                    <Toggle
                      label="Mode salon"
                      checked={preferences.appearance.loungeEnabled}
                      onChange={(checked) => update('appearance', { loungeEnabled: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Délai du mode salon"
                    description="Temps d’inactivité avant l’horloge."
                    keywords="délai inactivité veille"
                    query={query}
                  >
                    <RangeField
                      label="Délai du mode salon"
                      value={preferences.appearance.loungeIdleMinutes}
                      min={1}
                      max={60}
                      step={1}
                      unit=" min"
                      disabled={!preferences.appearance.loungeEnabled}
                      onChange={(value) => update('appearance', { loungeIdleMinutes: value })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Horloge dans le mode salon"
                    description="Affiche l’heure et la date sur l’écran de veille."
                    keywords="horloge heure date"
                    query={query}
                  >
                    <Toggle
                      label="Horloge dans le mode salon"
                      checked={preferences.appearance.showClock}
                      onChange={(checked) => update('appearance', { showClock: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Contraste élevé"
                    description="Renforce les bordures et les textes pour les écrans peu lumineux."
                    keywords="contraste lisibilité"
                    query={query}
                  >
                    <Toggle
                      label="Contraste élevé"
                      checked={preferences.appearance.highContrast}
                      onChange={(checked) => update('appearance', { highContrast: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Anneau de focus"
                    description="Montre clairement l’élément sélectionné au clavier."
                    keywords="focus clavier contour"
                    query={query}
                  >
                    <Toggle
                      label="Anneau de focus"
                      checked={preferences.appearance.focusRing}
                      onChange={(checked) => update('appearance', { focusRing: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Coins arrondis"
                    description="Applique les arrondis du thème aux cartes et aux boutons."
                    keywords="arrondi rayon"
                    query={query}
                  >
                    <Toggle
                      label="Coins arrondis"
                      checked={preferences.appearance.roundedCorners}
                      onChange={(checked) => update('appearance', { roundedCorners: checked })}
                    />
                  </SettingRow>
                </SectionCard>
              );

            case 'studio':
              return (
                <SectionCard
                  key={section.id}
                  id="studio"
                  title="Studio"
                  description="Valeurs par défaut des quatre ateliers : export, rendu et sauvegarde."
                  onReset={() => resetSection('studio')}
                >
                  <SettingRow
                    title="Préréglage d’export"
                    description="Qualité appliquée par défaut aux nouveaux exports."
                    keywords="export qualité web haute archive"
                    query={query}
                  >
                    <SelectField<StudioPreset>
                      label="Préréglage d’export"
                      value={preferences.studio.preset}
                      options={[
                        { value: 'web', label: 'Web (léger)' },
                        { value: 'high', label: 'Haute qualité' },
                        { value: 'archive', label: 'Archive (maximal)' },
                      ]}
                      onChange={(value) => update('studio', { preset: value })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Dossier d’export"
                    description="Nom du dossier proposé par défaut. Les exports restent sur cet appareil."
                    keywords="dossier export destination"
                    query={query}
                  >
                    <TextField
                      label="Dossier d’export"
                      value={preferences.studio.exportFolder}
                      onChange={(value) => update('studio', { exportFolder: value })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="File de rendus"
                    description="Met les rendus longs en attente au lieu de bloquer l’atelier."
                    keywords="rendu file attente"
                    query={query}
                  >
                    <Toggle
                      label="File de rendus"
                      checked={preferences.studio.queueRenders}
                      onChange={(checked) => update('studio', { queueRenders: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Aperçu avant / après"
                    description="Montre le résultat à côté de l’image d’origine dans l’atelier photo."
                    keywords="aperçu comparaison avant après"
                    query={query}
                  >
                    <Toggle
                      label="Aperçu avant / après"
                      checked={preferences.studio.beforeAfter}
                      onChange={(checked) => update('studio', { beforeAfter: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Sauvegarde automatique"
                    description="Enregistre le projet en cours après chaque modification."
                    keywords="sauvegarde auto projet"
                    query={query}
                  >
                    <Toggle
                      label="Sauvegarde automatique"
                      checked={preferences.studio.autosave}
                      onChange={(checked) => update('studio', { autosave: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Bibliothèque d’assets partagée"
                    description="Les images, polices et modèles importés sont proposés aux quatre ateliers."
                    keywords="assets ressources partage"
                    query={query}
                  >
                    <Toggle
                      label="Bibliothèque d’assets partagée"
                      checked={preferences.studio.sharedAssets}
                      onChange={(checked) => update('studio', { sharedAssets: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Garder les originaux"
                    description="Conserve les fichiers importés après un export."
                    keywords="originaux fichiers garder"
                    query={query}
                  >
                    <Toggle
                      label="Garder les originaux"
                      checked={preferences.studio.keepOriginals}
                      onChange={(checked) => update('studio', { keepOriginals: checked })}
                    />
                  </SettingRow>
                </SectionCard>
              );

            case 'progress':
              return (
                <SectionCard
                  key={section.id}
                  id="progress"
                  title="Progression et habitudes"
                  description="Objectif hebdomadaire, série de jours et éléments visibles sur la page « Ma progression »."
                  onReset={() => resetSection('progress')}
                >
                  <SettingRow
                    title="Objectif hebdomadaire"
                    description="Nombre de minutes de jeu visé pour la semaine."
                    keywords="objectif semaine but"
                    query={query}
                  >
                    <NumberField
                      label="Objectif hebdomadaire"
                      value={preferences.progress.weeklyGoalMinutes}
                      min={30}
                      max={2400}
                      step={30}
                      unit="min / semaine"
                      onChange={(value) => update('progress', { weeklyGoalMinutes: value })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Série de jours"
                    description="Compte les jours consécutifs avec au moins un lancement."
                    keywords="streak série jours régularité"
                    query={query}
                  >
                    <Toggle
                      label="Afficher la série de jours"
                      checked={preferences.progress.streak}
                      onChange={(checked) => update('progress', { streak: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Flammes de la série"
                    description="La flamme grandit à 3, 7, 14 et 30 jours. Elle s’éteint si un jour est sauté."
                    keywords="flamme feu série"
                    query={query}
                  >
                    <Toggle
                      label="Flammes de la série"
                      checked={preferences.progress.flames}
                      onChange={(checked) => update('progress', { flames: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Activité des amis"
                    description="Affiche le panneau des amis. Il restera vide tant que le serveur et les comptes en ligne n’existent pas."
                    keywords="amis social activité"
                    query={query}
                  >
                    <Toggle
                      label="Activité des amis"
                      checked={preferences.progress.friendsActivity}
                      onChange={(checked) => update('progress', { friendsActivity: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Défis communautaires"
                    description="Affiche les défis locaux de la semaine. Les défis en ligne demanderont le serveur."
                    keywords="défis challenges"
                    query={query}
                  >
                    <Toggle
                      label="Défis communautaires"
                      checked={preferences.progress.challenges}
                      onChange={(checked) => update('progress', { challenges: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Partage de captures"
                    description="Ajoute le bouton de partage sur les captures et les clips."
                    keywords="partage captures clips"
                    query={query}
                  >
                    <Toggle
                      label="Partage de captures"
                      checked={preferences.progress.shareCaptures}
                      onChange={(checked) => update('progress', { shareCaptures: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Mettre les succès en avant"
                    description="Place les succès débloqués en haut de la page de progression."
                    keywords="succès badges avant"
                    query={query}
                  >
                    <Toggle
                      label="Mettre les succès en avant"
                      checked={preferences.progress.highlightAchievements}
                      onChange={(checked) => update('progress', { highlightAchievements: checked })}
                    />
                  </SettingRow>
                </SectionCard>
              );

            case 'updates':
              return (
                <SectionCard
                  key={section.id}
                  id="updates"
                  title="Mises à jour"
                  description="Canal de version et comportement après une mise à jour. Aucune donnée personnelle n’est envoyée."
                  onReset={() => resetSection('updates')}
                >
                  <SettingRow
                    title="Canal de mise à jour"
                    description="« Stable » reçoit les versions publiées. « Bêta » reçoit aussi les versions de test."
                    keywords="canal beta stable version"
                    query={query}
                  >
                    <SelectField<UpdateChannel>
                      label="Canal de mise à jour"
                      value={preferences.updates.channel}
                      options={[
                        { value: 'stable', label: 'Stable' },
                        { value: 'beta', label: 'Bêta' },
                      ]}
                      onChange={(value) => update('updates', { channel: value })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Chercher au démarrage"
                    description="Après le démarrage (délai de 45 s), vérifie une nouvelle version une fois par jour au maximum, uniquement en ligne."
                    keywords="recherche automatique démarrage"
                    query={query}
                  >
                    <Toggle
                      label="Chercher les mises à jour au démarrage"
                      checked={preferences.updates.autoCheck}
                      onChange={(checked) => update('updates', { autoCheck: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Garder la session"
                    description="Après le redémarrage, retrouve la page ouverte et la position de défilement."
                    keywords="session redémarrage reprise"
                    query={query}
                  >
                    <Toggle
                      label="Garder la session après une mise à jour"
                      checked={preferences.updates.keepSession}
                      onChange={(checked) => update('updates', { keepSession: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Notes de version"
                    description="Affiche les notes publiées avec la nouvelle version."
                    keywords="notes changelog version"
                    query={query}
                  >
                    <Toggle
                      label="Afficher les notes de version"
                      checked={preferences.updates.showNotes}
                      onChange={(checked) => update('updates', { showNotes: checked })}
                    />
                  </SettingRow>
                </SectionCard>
              );

            case 'performance':
              return (
                <SectionCard
                  key={section.id}
                  id="performance"
                  title="Performance"
                  description="Réglages pour les appareils modestes. Le mode économie peut être activé sans perdre ses données."
                  onReset={() => resetSection('performance')}
                >
                  <SettingRow
                    title="Mode économie"
                    description="Réduit les animations, les flous et la fréquence du fond animé."
                    keywords="économie énergie cpu"
                    query={query}
                  >
                    <Toggle
                      label="Mode économie"
                      checked={preferences.performance.ecoMode}
                      onChange={(checked) => update('performance', { ecoMode: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Cache d’images"
                    description="Garde les jaquettes en mémoire pour éviter de les télécharger deux fois."
                    keywords="cache images jaquettes"
                    query={query}
                  >
                    <Toggle
                      label="Cache d’images"
                      checked={preferences.performance.imageCache}
                      onChange={(checked) => update('performance', { imageCache: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Chargement progressif des listes"
                    description="Affiche les jeux par paquets pour garder une interface fluide avec des milliers d’entrées."
                    keywords="virtualisation listes progressive"
                    query={query}
                  >
                    <Toggle
                      label="Chargement progressif des listes"
                      checked={preferences.performance.virtualizeLists}
                      onChange={(checked) => update('performance', { virtualizeLists: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Diagnostic intégré"
                    description="Affiche les images en échec et les compteurs de la session dans les réglages."
                    keywords="diagnostic erreurs mesures"
                    query={query}
                  >
                    <Toggle
                      label="Diagnostic intégré"
                      checked={preferences.performance.diagnostics}
                      onChange={(checked) => update('performance', { diagnostics: checked })}
                    />
                  </SettingRow>
                  {preferences.performance.diagnostics ? (
                    <div className="mt-3 grid gap-2 rounded-xl border border-white/10 bg-black/15 p-3 text-[11px] text-ink-secondary sm:grid-cols-3">
                      <span>
                        Jeux suivis : <strong className="text-ink-primary">local</strong>
                      </span>
                      <span>
                        Rendu : <strong className="text-ink-primary">WebView</strong>
                      </span>
                      <span>
                        Données : <strong className="text-ink-primary">cet appareil</strong>
                      </span>
                    </div>
                  ) : null}
                </SectionCard>
              );

            case 'accessibility':
              return (
                <SectionCard
                  key={section.id}
                  id="accessibility"
                  title="Accessibilité"
                  description="Clavier, taille du texte et mouvements. Ces choix complètent le réglage « Réduire les animations » du système."
                  onReset={() => resetSection('accessibility')}
                >
                  <SettingRow
                    title="Navigation au clavier"
                    description="Tab parcourt les contrôles et Entrée active le bouton choisi."
                    keywords="clavier tab focus"
                    query={query}
                  >
                    <Toggle
                      label="Navigation au clavier"
                      checked={preferences.accessibility.keyboardNav}
                      onChange={(checked) => update('accessibility', { keyboardNav: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Taille du texte"
                    description="Agrandit ou réduit tous les textes de l’interface."
                    keywords="texte taille police zoom"
                    query={query}
                  >
                    <RangeField
                      label="Taille du texte"
                      value={preferences.accessibility.textScale}
                      min={0.9}
                      max={1.3}
                      step={0.05}
                      unit="×"
                      onChange={(value) => update('accessibility', { textScale: value })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Décrire les animations"
                    description="Ajoute un texte qui explique chaque animation décorative."
                    keywords="animation description mouvement"
                    query={query}
                  >
                    <Toggle
                      label="Décrire les animations"
                      checked={preferences.accessibility.describeAnimations}
                      onChange={(checked) => update('accessibility', { describeAnimations: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Réduire les flashs"
                    description="Supprime les variations brusques de luminosité."
                    keywords="flash lumière clignotement"
                    query={query}
                  >
                    <Toggle
                      label="Réduire les flashs"
                      checked={preferences.accessibility.reduceFlashing}
                      onChange={(checked) => update('accessibility', { reduceFlashing: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Grandes zones cliquables"
                    description="Agrandit les boutons et les cases à cocher."
                    keywords="zones cliquables boutons taille"
                    query={query}
                  >
                    <Toggle
                      label="Grandes zones cliquables"
                      checked={preferences.accessibility.largeHitAreas}
                      onChange={(checked) => update('accessibility', { largeHitAreas: checked })}
                    />
                  </SettingRow>
                  <SettingRow
                    title="Souligner les liens"
                    description="Ajoute un soulignement permanent aux liens, pour ne pas dépendre de la couleur."
                    keywords="liens souligner couleur"
                    query={query}
                  >
                    <Toggle
                      label="Souligner les liens"
                      checked={preferences.accessibility.underlineLinks}
                      onChange={(checked) => update('accessibility', { underlineLinks: checked })}
                    />
                  </SettingRow>
                </SectionCard>
              );

            case 'data':
              return (
                <SectionCard
                  key={section.id}
                  id="data"
                  title="Données des réglages"
                  description="Sauvegarde ou remise à zéro. Les jeux, les comptes et les projets Studio ne sont pas touchés."
                  onReset={resetAll}
                >
                  <div className="grid gap-2 text-xs text-ink-secondary sm:grid-cols-2">
                    <div className="rounded-lg border border-white/10 bg-black/15 px-3 py-2">
                      Collections : <strong className="text-ink-primary">{preferences.data.collections.length}</strong>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-black/15 px-3 py-2">
                      Scans enregistrés : <strong className="text-ink-primary">{preferences.data.scanLog.length}</strong>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-black/15 px-3 py-2">
                      Sessions : <strong className="text-ink-primary">{preferences.data.sessions.length}</strong>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-black/15 px-3 py-2">
                      Jours actifs : <strong className="text-ink-primary">{preferences.data.activityDays.length}</strong>
                      {streak > 0 ? ` · série ${streak} j` : ''}
                      {preferences.progress.flames && streak > 0
                        ? ` · ${FLAME_LABELS[flameLevel(streak)]}`
                        : ''}
                    </div>
                    {preferences.data.lastSession ? (
                      <div className="rounded-lg border border-white/10 bg-black/15 px-3 py-2 sm:col-span-2">
                        Dernière session : <strong className="text-ink-primary">{preferences.data.lastSession.title}</strong>
                        {' · '}
                        {formatDate(preferences.data.lastSession.startedAt)}
                      </div>
                    ) : null}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={exportPreferences}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.09]"
                    >
                      <Download className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                      Exporter en JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.09]"
                    >
                      <Upload className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                      Importer un JSON
                    </button>
                    <button
                      type="button"
                      onClick={resetData}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-300/25 bg-red-300/[0.06] px-3 py-2 text-xs font-medium text-red-200 hover:bg-red-300/[0.12]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                      Effacer les données des réglages
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      aria-label="Importer un fichier de réglages JSON"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void importPreferences(file);
                        event.target.value = '';
                      }}
                    />
                  </div>

                  {importMessage ? (
                    <p
                      role="status"
                      className={`mt-3 flex items-start gap-1.5 rounded-lg border px-3 py-2 text-[11px] ${
                        importMessage.tone === 'ok'
                          ? 'border-emerald-300/20 bg-emerald-300/10 text-emerald-100'
                          : 'border-red-300/20 bg-red-300/10 text-red-200'
                      }`}
                    >
                      {importMessage.tone === 'ok' ? (
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                      )}
                      {importMessage.text}
                    </p>
                  ) : null}

                  <p className="mt-3 text-[11px] leading-relaxed text-ink-muted">
                    « Réinitialiser » en haut de cette section remet tous les réglages d’origine. Les
                    jeux, les comptes locaux et les projets des ateliers restent en place.
                  </p>
                </SectionCard>
              );

            default:
              return null;
          }
        })}

      </div>

      {searching ? (
        <p className="mt-3 text-[11px] text-ink-muted">
          Résultats pour « {query} ». Efface la recherche pour revenir aux sections.
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
        <p className="text-[11px] text-ink-muted">
          Chaque réglage est local. Rien n’est envoyé à un serveur.
        </p>
        <button
          type="button"
          onClick={resetAll}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
        >
          <RotateCcw className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
          Tout réinitialiser
        </button>
      </div>
    </section>
  );
}
