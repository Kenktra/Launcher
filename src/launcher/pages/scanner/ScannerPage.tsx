import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Disc3,
  FolderX,
  Gamepad2,
  HelpCircle,
  Info,
  Layers,
  Loader2,
  Monitor,
  Package,
  Radar,
  RefreshCw,
  Rocket,
  Search,
  ShieldAlert,
  Sparkles,
  Terminal,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ModalDialog';
import { EmptyState, PageHeader, PlatformBadge, formatRelativeDate } from '@/launcher/components';
import { useLauncherStore } from '@/launcher/store';
import { useScannerStore } from '@/launcher/scanner/store';
import { computeScanAnalysis } from '@/launcher/scanner/engine';
import {
  SCAN_CATEGORIES,
  SCAN_CATEGORY_LABELS,
  SCAN_CATEGORY_ORDER,
  SCAN_CATEGORY_TONES,
  type DuplicateGroup,
  type ScanAnalysis,
  type ScanCategory,
} from '@/launcher/scanner/types';
import type { ScanStatus } from '@/launcher/types';
import { useToastStore } from '@/stores/toastStore';
import { OnyxHint } from '@/launcher/mascot/OnyxMascot';

const STATUS_LABELS: Record<ScanStatus, string> = {
  new: 'Nouveau',
  known: 'Connu',
  added: 'Ajouté',
  ignored: 'Ignoré',
  banned: 'Banni',
};

const STATUS_TONES: Record<ScanStatus, string> = {
  new: 'border-accent/30 bg-accent/10 text-accent',
  known: 'border-white/15 bg-white/[0.06] text-ink-secondary',
  added: 'border-emerald-300/25 bg-emerald-400/10 text-emerald-200',
  ignored: 'border-white/10 bg-white/[0.03] text-ink-muted',
  banned: 'border-rose-300/25 bg-rose-400/10 text-rose-200',
};

function categoryIcon(category: ScanCategory, className = 'h-4 w-4'): ReactNode {
  switch (category) {
    case 'game':
      return <Gamepad2 className={className} strokeWidth={1.8} aria-hidden="true" />;
    case 'application':
      return <Monitor className={className} strokeWidth={1.8} aria-hidden="true" />;
    case 'software':
      return <Package className={className} strokeWidth={1.8} aria-hidden="true" />;
    case 'launcher':
      return <Rocket className={className} strokeWidth={1.8} aria-hidden="true" />;
    case 'emulator':
      return <Disc3 className={className} strokeWidth={1.8} aria-hidden="true" />;
    case 'devtool':
      return <Wrench className={className} strokeWidth={1.8} aria-hidden="true" />;
    case 'system':
      return <Terminal className={className} strokeWidth={1.8} aria-hidden="true" />;
    case 'junk':
      return <ShieldAlert className={className} strokeWidth={1.8} aria-hidden="true" />;
    default:
      return <HelpCircle className={className} strokeWidth={1.8} aria-hidden="true" />;
  }
}

function formatSize(bytes: number): string {
  if (!bytes || bytes <= 0) return 'Taille inconnue';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  if (bytes < 1024 * 1024 * 1024) return `${Math.round(bytes / 1024 / 1024)} Mo`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} Go`;
}

function confidenceTone(confidence: number): string {
  if (confidence >= 75) return 'bg-emerald-400';
  if (confidence >= 50) return 'bg-amber-300';
  return 'bg-rose-400';
}

function CategoryBadge({ category }: { category: ScanCategory }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${SCAN_CATEGORY_TONES[category]}`}
    >
      {categoryIcon(category, 'h-3 w-3')}
      {SCAN_CATEGORY_LABELS[category]}
    </span>
  );
}

function ConfidenceMeter({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-1.5" title="Niveau de confiance de la classification">
      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
        <span
          className={`block h-full rounded-full ${confidenceTone(value)}`}
          style={{ width: `${Math.max(4, Math.min(100, value))}%` }}
        />
      </span>
      <span className="tabular-nums text-[10px] text-ink-secondary">Confiance {value} %</span>
    </span>
  );
}

function SummaryTile({
  label,
  value,
  detail,
  tone = 'text-ink-primary',
  icon,
}: {
  label: string;
  value: string;
  detail: string;
  tone?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.035] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">{label}</span>
        <span className="text-ink-muted">{icon}</span>
      </div>
      <p className={`mt-1.5 text-2xl font-semibold tabular-nums tracking-tight ${tone}`}>{value}</p>
      <p className="mt-0.5 text-[11px] text-ink-secondary">{detail}</p>
    </div>
  );
}

function CorrectionPanel({
  item,
  group,
  onMerge,
}: {
  item: ScanAnalysis;
  group: DuplicateGroup | null;
  onMerge: (group: DuplicateGroup) => void;
}) {
  const setOverride = useScannerStore((state) => state.setOverride);
  const clearOverride = useScannerStore((state) => state.clearOverride);
  const upsertRule = useScannerStore((state) => state.upsertRule);
  const removeRule = useScannerStore((state) => state.removeRule);
  const addExclusion = useScannerStore((state) => state.addExclusion);
  const reanalyze = useScannerStore((state) => state.reanalyze);
  const pushToast = useToastStore((state) => state.pushToast);
  const [title, setTitle] = useState(item.title);
  const [category, setCategory] = useState<ScanCategory>(item.category);
  const [launchPath, setLaunchPath] = useState(item.launchPath);
  const [learn, setLearn] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const inputId = `scan-correction-${item.stableKey.replace(/[^a-z0-9]/gi, '-')}`;

  const hasCorrection = Boolean(item.override || item.rule || item.learned);

  const save = () => {
    const cleanTitle = title.trim();
    const cleanPath = launchPath.trim();
    setOverride(item.stableKey, {
      category,
      title: cleanTitle,
      launchPath: cleanPath,
    });
    if (learn) {
      upsertRule({
        signatureKey: item.signatureKey,
        category,
        title: cleanTitle,
        launchPath: cleanPath,
      });
    } else if (item.rule) {
      removeRule(item.signatureKey);
    }
    setFeedback(
      learn
        ? 'Correction enregistrée et mémorisée pour les prochains scans.'
        : 'Correction enregistrée pour cet élément uniquement.',
    );
  };

  const reset = () => {
    clearOverride(item.stableKey);
    if (item.rule) removeRule(item.signatureKey);
    setTitle(item.originalTitle || item.title);
    setCategory('unknown');
    setLaunchPath(item.path);
    setLearn(true);
    setFeedback('Correction réinitialisée.');
  };

  const exclude = () => {
    if (!item.folder) {
      pushToast({ tone: 'info', title: 'Dossier introuvable', description: 'Cet élément n’a pas de dossier parent.' });
      return;
    }
    const added = addExclusion(item.folder);
    if (added) {
      pushToast({
        tone: 'success',
        title: 'Dossier exclu',
        description: `${item.folder} sera ignoré aux prochains scans. Aucun fichier n’est supprimé.`,
      });
    } else {
      pushToast({ tone: 'info', title: 'Déjà exclu', description: 'Ce dossier figure déjà dans les exclusions.' });
    }
  };

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-white/10 bg-black/20 p-3.5">
      <div className="grid gap-3 lg:grid-cols-2">
        <div>
          <h4 className="text-xs font-semibold text-ink-primary">Indices de classification</h4>
          {item.reasons.length === 0 ? (
            <p className="mt-1 text-[11px] text-ink-muted">Aucun indice exploitable.</p>
          ) : (
            <ul className="mt-1.5 space-y-1">
              {item.reasons.map((reason, index) => (
                <li
                  key={`${reason.signal}-${index}`}
                  className="flex items-start justify-between gap-2 rounded-lg border border-white/8 bg-white/[0.03] px-2 py-1.5 text-[11px]"
                >
                  <span className="min-w-0">
                    <span className="font-medium text-ink-primary">{reason.signal}</span>
                    <span className="text-ink-secondary"> · {reason.detail}</span>
                  </span>
                  {reason.weight > 0 ? (
                    <span className="shrink-0 tabular-nums text-ink-muted">+{reason.weight}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h4 className="text-xs font-semibold text-ink-primary">Informations reconnues</h4>
          {item.recognized ? (
            <dl className="mt-1.5 space-y-1 text-[11px]">
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Nom officiel</dt>
                <dd className="text-right font-medium text-ink-primary">{item.recognized.officialName}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Éditeur</dt>
                <dd className="text-right text-ink-secondary">{item.recognized.publisher}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Identifiant</dt>
                <dd className="truncate text-right font-mono text-ink-secondary">{item.recognized.id}</dd>
              </div>
              {item.recognized.version ? (
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Version</dt>
                  <dd className="text-right text-ink-secondary">{item.recognized.version}</dd>
                </div>
              ) : null}
              {item.recognized.engine ? (
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Moteur</dt>
                  <dd className="text-right text-ink-secondary">{item.recognized.engine}</dd>
                </div>
              ) : null}
            </dl>
          ) : (
            <p className="mt-1.5 text-[11px] leading-relaxed text-ink-secondary">
              Aucune correspondance connue. L’élément n’est ni supprimé ni ajouté automatiquement :
              tu peux confirmer sa nature ci-dessous.
            </p>
          )}
          <dl className="mt-2 space-y-1 border-t border-white/8 pt-2 text-[11px]">
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Chemin détecté</dt>
              <dd className="break-all text-right font-mono text-ink-secondary">{item.path}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Signature locale</dt>
              <dd className="break-all text-right font-mono text-ink-muted">{item.signatureKey}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Source</dt>
              <dd className="text-right text-ink-secondary">{item.source}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Vu le</dt>
              <dd className="text-right text-ink-secondary">{formatRelativeDate(item.raw.lastSeen)}</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="rounded-xl border border-white/10 bg-white/[0.025] p-3">
        <h4 className="text-xs font-semibold text-ink-primary">Corriger cet élément</h4>
        <p className="mt-0.5 text-[11px] text-ink-muted">
          Rien n’est déplacé sur le disque. La correction sert au classement et au lancement.
        </p>
        <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
          <div>
            <label htmlFor={`${inputId}-title`} className="block text-[11px] font-medium text-ink-secondary">
              Nom affiché
            </label>
            <input
              id={`${inputId}-title`}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={120}
              className="mt-1 w-full rounded-lg border border-white/12 bg-black/25 px-2.5 py-1.5 text-xs text-ink-primary outline-none focus:border-accent/60"
            />
          </div>
          <div>
            <label htmlFor={`${inputId}-category`} className="block text-[11px] font-medium text-ink-secondary">
              Catégorie
            </label>
            <select
              id={`${inputId}-category`}
              value={category}
              onChange={(event) => setCategory(event.target.value as ScanCategory)}
              className="mt-1 w-full rounded-lg border border-white/12 bg-black/25 px-2.5 py-1.5 text-xs text-ink-primary outline-none focus:border-accent/60"
            >
              {SCAN_CATEGORIES.map((option) => (
                <option key={option} value={option} className="bg-[#15171a]">
                  {SCAN_CATEGORY_LABELS[option]}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor={`${inputId}-path`} className="block text-[11px] font-medium text-ink-secondary">
              Chemin de lancement
            </label>
            <input
              id={`${inputId}-path`}
              value={launchPath}
              onChange={(event) => setLaunchPath(event.target.value)}
              maxLength={512}
              spellCheck={false}
              className="mt-1 w-full rounded-lg border border-white/12 bg-black/25 px-2.5 py-1.5 font-mono text-[11px] text-ink-primary outline-none focus:border-accent/60"
            />
          </div>
        </div>
        <label className="mt-2.5 flex cursor-pointer items-start gap-2 text-[11px] text-ink-secondary">
          <input
            type="checkbox"
            checked={learn}
            onChange={(event) => setLearn(event.target.checked)}
            className="mt-0.5 h-3.5 w-3.5 accent-[var(--accent-primary)]"
          />
          <span>
            Mémoriser cette correction pour les prochains scans (règle locale, jamais publiée)
          </span>
        </label>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={save}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-accent-contrast transition-opacity hover:opacity-90"
          >
            <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            Enregistrer la correction
          </button>
          <button
            type="button"
            onClick={reset}
            disabled={!hasCorrection}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-white/[0.06] hover:text-ink-primary disabled:opacity-40"
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            Réinitialiser la correction
          </button>
          <button
            type="button"
            onClick={() => {
              reanalyze(item.stableKey);
              setFeedback('Analyse relancée avec les indices et règles actuels.');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-white/[0.06] hover:text-ink-primary"
          >
            <Radar className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            Relancer l’analyse
          </button>
          <button
            type="button"
            onClick={exclude}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-white/[0.06] hover:text-ink-primary"
          >
            <FolderX className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            Exclure le dossier
          </button>
          {group ? (
            <button
              type="button"
              onClick={() => onMerge(group)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/25 bg-amber-300/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-100 transition-colors hover:bg-amber-300/20"
            >
              <Layers className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Fusionner ce doublon
            </button>
          ) : null}
        </div>
        {feedback ? (
          <p role="status" className="mt-2 text-[11px] text-emerald-200">
            {feedback}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function ScanRow({
  item,
  group,
  expanded,
  onToggle,
}: {
  item: ScanAnalysis;
  group: DuplicateGroup | null;
  expanded: boolean;
  onToggle: () => void;
}) {
  const acceptItem = useScannerStore((state) => state.acceptItem);
  const ignoreItem = useScannerStore((state) => state.ignoreItem);
  const restoreItem = useScannerStore((state) => state.restoreItem);
  const mergeGroup = useScannerStore((state) => state.mergeGroup);
  const [busy, setBusy] = useState(false);

  const active = item.status === 'new' || item.status === 'known' || item.status === 'added';
  const canQuickAdd = active && item.status !== 'added' && item.category !== 'unknown' && item.category !== 'junk';

  const add = async () => {
    setBusy(true);
    try {
      await acceptItem(item);
    } finally {
      setBusy(false);
    }
  };
  const toggleIgnore = async () => {
    setBusy(true);
    try {
      if (item.status === 'ignored') await restoreItem(item);
      else await ignoreItem(item);
    } finally {
      setBusy(false);
    }
  };

  return (
    <article
      data-scan-key={item.stableKey}
      className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-3"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <span
          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${SCAN_CATEGORY_TONES[item.category]}`}
        >
          {categoryIcon(item.category, 'h-5 w-5')}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="truncate text-sm font-semibold text-ink-primary">{item.title}</h3>
            <CategoryBadge category={item.category} />
            {item.recognized ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300/20 bg-emerald-400/[0.07] px-1.5 py-0.5 text-[10px] font-medium text-emerald-200">
                <Sparkles className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                Reconnu
              </span>
            ) : null}
            {item.learned ? (
              <span className="rounded-md border border-accent/25 bg-accent/10 px-1.5 py-0.5 text-[10px] font-medium text-accent">
                Règle apprise
              </span>
            ) : null}
            {item.needsReview && item.status !== 'ignored' && item.status !== 'banned' ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-300/25 bg-amber-300/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-100">
                <AlertTriangle className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                À vérifier
              </span>
            ) : null}
            {item.isDuplicate ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-sky-300/25 bg-sky-400/10 px-1.5 py-0.5 text-[10px] font-medium text-sky-200">
                <Layers className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                Doublon potentiel
              </span>
            ) : null}
            {item.mergedFrom.length > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300/25 bg-emerald-400/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-200">
                <Layers className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                {item.altPaths.length} chemins fusionnés
              </span>
            ) : null}
            <span
              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${STATUS_TONES[item.status]}`}
            >
              {STATUS_LABELS[item.status]}
            </span>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-secondary">
            <ConfidenceMeter value={item.confidence} />
            <PlatformBadge platform={item.platform} />
            <span>{formatSize(item.sizeBytes)}</span>
            <span>Source : {item.source}</span>
            {item.recognized?.publisher ? <span>Éditeur : {item.recognized.publisher}</span> : null}
            {item.title !== item.originalTitle ? (
              <span className="text-ink-muted">Nom détecté : {item.originalTitle}</span>
            ) : null}
          </div>

          <p className="mt-1.5 break-all font-mono text-[10px] leading-snug text-ink-muted">
            {item.launchPath}
            {item.launchPath !== item.path ? (
              <span className="block text-ink-muted/80">Détecté : {item.path}</span>
            ) : null}
          </p>
          {item.altPaths.length > 1 ? (
            <ul className="mt-1 space-y-0.5">
              {item.altPaths
                .filter((path) => path !== item.launchPath)
                .map((path) => (
                  <li key={path} className="break-all font-mono text-[10px] text-ink-secondary">
                    Chemin conservé : {path}
                  </li>
                ))}
            </ul>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {canQuickAdd ? (
            <button
              type="button"
              onClick={() => void add()}
              disabled={busy}
              className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              Ajouter
            </button>
          ) : null}
          {item.status === 'added' ? (
            <span className="rounded-lg border border-emerald-300/25 bg-emerald-400/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200">
              Dans la bibliothèque
            </span>
          ) : null}
          {item.category === 'unknown' && active ? (
            <button
              type="button"
              onClick={onToggle}
              className="inline-flex items-center gap-1 rounded-lg border border-white/14 bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-medium text-ink-primary hover:bg-white/[0.09]"
            >
              Identifier
            </button>
          ) : null}
          {item.status === 'ignored' ? (
            <button
              type="button"
              onClick={() => void toggleIgnore()}
              disabled={busy}
              className="rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] disabled:opacity-50"
            >
              Restaurer
            </button>
          ) : item.status === 'new' || item.status === 'known' ? (
            <button
              type="button"
              onClick={() => void toggleIgnore()}
              disabled={busy}
              className="rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] disabled:opacity-50"
            >
              Ignorer
            </button>
          ) : null}
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
          >
            {expanded ? (
              <>
                Réduire
                <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              </>
            ) : (
              <>
                Détails
                <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </div>

      {expanded ? <CorrectionPanel item={item} group={group} onMerge={mergeGroup} /> : null}
    </article>
  );
}

export function ScannerPage() {
  const scanGames = useLauncherStore((state) => state.scanGames);
  const scanning = useLauncherStore((state) => state.scanning);
  const scanProgress = useLauncherStore((state) => state.scanProgress);
  const scanSummary = useLauncherStore((state) => state.scanSummary);
  const startScan = useLauncherStore((state) => state.startScan);
  const cancelScan = useLauncherStore((state) => state.cancelScan);
  const refreshScan = useLauncherStore((state) => state.refreshScan);

  const rules = useScannerStore((state) => state.rules);
  const exclusions = useScannerStore((state) => state.exclusions);
  const overrides = useScannerStore((state) => state.overrides);
  const merges = useScannerStore((state) => state.merges);
  const localIgnores = useScannerStore((state) => state.localIgnores);
  const localAdded = useScannerStore((state) => state.localAdded);
  const epoch = useScannerStore((state) => state.epoch);
  const addExclusion = useScannerStore((state) => state.addExclusion);
  const removeExclusion = useScannerStore((state) => state.removeExclusion);
  const mergeGroup = useScannerStore((state) => state.mergeGroup);
  const unmergeGroup = useScannerStore((state) => state.unmergeGroup);
  const importRules = useScannerStore((state) => state.importRules);
  const exportRules = useScannerStore((state) => state.exportRules);
  const removeRule = useScannerStore((state) => state.removeRule);
  const resetKnowledge = useScannerStore((state) => state.resetKnowledge);

  const [categoryFilter, setCategoryFilter] = useState<'all' | ScanCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ScanStatus>('all');
  const [query, setQuery] = useState('');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [exclusionInput, setExclusionInput] = useState('');
  const [exclusionError, setExclusionError] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [exportText, setExportText] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    // Charge les résultats déjà enregistrés (natif). En test ou en aperçu,
    // des résultats injectés dans le store ne sont jamais écrasés.
    if (scanGames.length === 0) void refreshScan('all');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshScan]);

  const computation = useMemo(
    () =>
      computeScanAnalysis(scanGames, {
        rules,
        exclusions,
        overrides,
        merges,
        localIgnores,
        localAdded,
      }),
    // `epoch` force le recalcul quand l'utilisateur relance une analyse.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scanGames, rules, exclusions, overrides, merges, localIgnores, localAdded, epoch],
  );
  const { items, duplicateGroups, summary } = computation;

  const recognizedGames = items.filter(
    (item) => item.category === 'game' && item.recognized && item.status !== 'ignored' && item.status !== 'banned',
  ).length;

  const categoryCounts = useMemo(() => {
    const counts = new Map<ScanCategory, number>();
    for (const item of items) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    return counts;
  }, [items]);

  const normalizedQuery = query.trim().toLowerCase();
  const visibleItems = items.filter((item) => {
    if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    if (!normalizedQuery) return true;
    return `${item.title} ${item.originalTitle} ${item.path} ${item.recognized?.officialName ?? ''} ${item.recognized?.publisher ?? ''}`
      .toLowerCase()
      .includes(normalizedQuery);
  });

  const mergedItems = items.filter((item) => item.mergedFrom.length > 0 && item.duplicateGroup);
  const groupsById = new Map(duplicateGroups.map((group) => [group.id, group]));

  const progressPercent =
    scanProgress && scanSummary && scanSummary.scanned > 0
      ? Math.min(100, Math.round((scanProgress.scanned / Math.max(1, scanSummary.scanned)) * 100))
      : scanning
        ? 12
        : 0;

  const submitExclusion = () => {
    const clean = exclusionInput.trim();
    if (!clean) {
      setExclusionError('Saisis le chemin d’un dossier à exclure.');
      return;
    }
    const added = addExclusion(clean);
    if (!added) {
      setExclusionError('Ce dossier est déjà exclu ou son chemin est invalide.');
      return;
    }
    setExclusionInput('');
    setExclusionError(null);
  };

  const handleImport = () => {
    const result = importRules(importText);
    if (!result.ok) {
      setImportError(result.error ?? 'Règles invalides.');
      return;
    }
    setImportError(null);
    setImportText('');
    setShowImport(false);
  };

  const resetFilters = () => {
    setCategoryFilter('all');
    setStatusFilter('all');
    setQuery('');
  };

  const filtersActive = categoryFilter !== 'all' || statusFilter !== 'all' || normalizedQuery.length > 0;

  return (
    <div>
      <PageHeader
        title="Scanner intelligent"
        description="Onyx Boot identifie la nature de chaque élément détecté : jeux, applications, outils, launchers, émulateurs ou éléments à identifier. Rien n’est ajouté, modifié ou supprimé automatiquement."
        actions={
          scanning ? (
            <button
              type="button"
              onClick={() => void cancelScan()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-sm font-medium text-ink-primary"
            >
              <X className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              Annuler
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startScan()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast"
            >
              <Radar className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              Lancer un scan
            </button>
          )
        }
      />

      <div className="mb-4">
        <OnyxHint
          context={scanning ? 'scanRunning' : scanSummary && !scanning ? 'scanDone' : 'scanIdle'}
          pose={scanning ? 'loading' : 'standing'}
          vars={{
            count: items.length,
            games: recognizedGames,
            unknown: items.filter((item) => item.category === 'unknown').length,
          }}
        />
      </div>

      {scanning || scanProgress ? (
        <div className="mb-4 rounded-xl border border-white/10 bg-white/[0.035] p-4">
          <div className="flex items-center justify-between gap-3 text-xs text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} strokeWidth={1.8} aria-hidden="true" />
              {scanning ? 'Scan en cours…' : 'Dernier scan'}
            </span>
            <span>
              {scanProgress?.scanned ?? 0} élément(s) parcouru(s) ·{' '}
              {scanProgress?.candidates ?? scanSummary?.candidates ?? 0} candidat(s)
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${progressPercent}%` }} />
          </div>
        </div>
      ) : null}

      {isBrowserOnly() ? (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-300/20 bg-amber-300/[0.06] px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-100">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          <span>
            Le parcours du disque nécessite l’application native. Ici, le scanner montre uniquement les
            résultats déjà présents dans l’application et n’invente aucune donnée.
          </span>
        </div>
      ) : null}

      <section aria-label="Résumé du scan" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryTile
          label="Jeux reconnus"
          value={String(summary.games)}
          detail={`${recognizedGames} reconnu(s) par signature ou manifeste`}
          icon={<Gamepad2 className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />}
        />
        <SummaryTile
          label="Applications et logiciels"
          value={String(summary.applications + summary.software)}
          detail={`${summary.applications} application(s) · ${summary.software} logiciel(s)`}
          icon={<Monitor className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />}
        />
        <SummaryTile
          label="Launchers et émulateurs"
          value={String(summary.launchers + summary.emulators)}
          detail={`${summary.launchers} launcher(s) · ${summary.emulators} émulateur(s)`}
          icon={<Rocket className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />}
        />
        <SummaryTile
          label="Outils et éléments techniques"
          value={String(summary.devtools + summary.system + summary.junk)}
          detail={`${summary.devtools} dév. · ${summary.system} système · ${summary.junk} technique(s)`}
          icon={<Wrench className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />}
        />
        <SummaryTile
          label="À identifier"
          value={String(summary.unknown)}
          detail="Aucune supposition : à confirmer par toi"
          tone={summary.unknown > 0 ? 'text-amber-100' : 'text-ink-primary'}
          icon={<HelpCircle className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />}
        />
        <SummaryTile
          label="Doublons potentiels"
          value={String(summary.duplicates)}
          detail="Fusion possible en conservant tous les chemins"
          tone={summary.duplicates > 0 ? 'text-sky-200' : 'text-ink-primary'}
          icon={<Layers className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />}
        />
        <SummaryTile
          label="À vérifier"
          value={String(summary.needsReview)}
          detail="Confiance faible ou indices ambigus"
          tone={summary.needsReview > 0 ? 'text-amber-100' : 'text-ink-primary'}
          icon={<AlertTriangle className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />}
        />
        <SummaryTile
          label="Éléments analysés"
          value={String(summary.total)}
          detail="Hors éléments ignorés ou bannis"
          icon={<Radar className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />}
        />
      </section>

      {duplicateGroups.length > 0 ? (
        <section
          aria-label="Doublons potentiels"
          className="mt-4 rounded-2xl border border-sky-300/20 bg-sky-400/[0.05] p-4"
        >
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-sky-200" strokeWidth={1.8} aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink-primary">
              Doublons potentiels ({duplicateGroups.length})
            </h2>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-secondary">
            Plusieurs installations du même titre ont été repérées. La fusion garde chaque chemin de
            lancement : aucun fichier n’est déplacé, fusionné sur le disque ni supprimé.
          </p>
          <div className="mt-3 space-y-2">
            {duplicateGroups.map((group) => (
              <div
                key={group.id}
                className="flex flex-col gap-2 rounded-xl border border-white/10 bg-black/20 p-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-xs font-semibold text-ink-primary">{group.title}</p>
                    <CategoryBadge category={group.category} />
                    <span className="text-[10px] text-ink-muted">
                      {group.items.length} installations distinctes
                    </span>
                  </div>
                  <ul className="mt-1 space-y-0.5">
                    {group.items.map((item) => (
                      <li key={item.stableKey} className="break-all font-mono text-[10px] text-ink-secondary">
                        {item.launchPath}
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => mergeGroup(group)}
                  className="shrink-0 rounded-lg border border-sky-300/30 bg-sky-400/10 px-2.5 py-1.5 text-[11px] font-semibold text-sky-100 hover:bg-sky-400/20"
                >
                  Fusionner et conserver les chemins
                </button>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {mergedItems.length > 0 ? (
        <section
          aria-label="Doublons fusionnés"
          className="mt-4 rounded-2xl border border-emerald-300/20 bg-emerald-400/[0.04] p-4"
        >
          <h2 className="text-sm font-semibold text-ink-primary">Doublons fusionnés ({mergedItems.length})</h2>
          <ul className="mt-2 space-y-2">
            {mergedItems.map((item) => (
              <li
                key={item.stableKey}
                className="flex flex-col gap-2 rounded-xl border border-white/10 bg-black/20 p-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-ink-primary">{item.title}</p>
                  {item.altPaths.map((path) => (
                    <p key={path} className="break-all font-mono text-[10px] text-ink-secondary">
                      {path}
                    </p>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => item.duplicateGroup && unmergeGroup(item.duplicateGroup)}
                  className="shrink-0 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
                >
                  Séparer les doublons
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-4 flex flex-col gap-2.5 rounded-2xl border border-white/10 bg-white/[0.025] p-3.5">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer par catégorie">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            aria-pressed={categoryFilter === 'all'}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
              categoryFilter === 'all' ? 'bg-white/[0.13] text-ink-primary' : 'text-ink-secondary hover:bg-white/[0.06]'
            }`}
          >
            Tout ({items.length})
          </button>
          {SCAN_CATEGORY_ORDER.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setCategoryFilter(category)}
              aria-pressed={categoryFilter === category}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                categoryFilter === category
                  ? 'bg-white/[0.13] text-ink-primary'
                  : 'text-ink-secondary hover:bg-white/[0.06]'
              }`}
            >
              {SCAN_CATEGORY_LABELS[category]} ({categoryCounts.get(category) ?? 0})
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="relative w-full flex-1">
            <span className="sr-only">Rechercher dans les résultats du scan</span>
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
              strokeWidth={1.8}
              aria-hidden="true"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Rechercher un nom, un éditeur, un chemin…"
              className="w-full rounded-lg border border-white/12 bg-black/20 py-1.5 pl-8 pr-3 text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
            />
          </label>
          <label className="flex items-center gap-2 text-[11px] text-ink-secondary">
            <span>Statut</span>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as 'all' | ScanStatus)}
              aria-label="Filtrer par statut"
              className="rounded-lg border border-white/12 bg-black/25 px-2.5 py-1.5 text-xs text-ink-primary outline-none focus:border-accent/60"
            >
              <option value="all" className="bg-[#15171a]">Tous les statuts</option>
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value} className="bg-[#15171a]">
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            icon={<Radar className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />}
            title="Aucun élément analysé"
            description={
              isBrowserOnly()
                ? 'Lance un scan depuis l’application native pour analyser les programmes de cet appareil. Rien n’est simulé ici.'
                : 'Lance un scan pour analyser les jeux, applications et outils présents sur cet appareil. Les éléments inconnus restent dans « À identifier ».'
            }
            action={
              <button
                type="button"
                onClick={() => void startScan()}
                disabled={scanning}
                className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast disabled:opacity-50"
              >
                Lancer un scan
              </button>
            }
          />
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-white/14 px-5 py-10 text-center">
          <p className="text-sm font-medium text-ink-primary">Aucun élément ne correspond à ces filtres.</p>
          <p className="mt-1 text-xs text-ink-secondary">
            {filtersActive
              ? 'Change de catégorie, de statut ou de recherche pour revoir les autres résultats.'
              : 'Aucun résultat pour le moment.'}
          </p>
          {filtersActive ? (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-3 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-white/[0.08]"
            >
              Réinitialiser les filtres
            </button>
          ) : null}
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          {visibleItems.map((item) => (
            <ScanRow
              key={item.stableKey}
              item={item}
              group={item.duplicateGroup ? groupsById.get(item.duplicateGroup) ?? null : null}
              expanded={expandedKey === item.stableKey}
              onToggle={() => setExpandedKey((current) => (current === item.stableKey ? null : item.stableKey))}
            />
          ))}
        </div>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center gap-2">
            <FolderX className="h-4 w-4 text-ink-secondary" strokeWidth={1.8} aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink-primary">Dossiers exclus des prochains scans</h2>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-secondary">
            Les scans futurs ignoreront ces dossiers. Les exclusions par défaut du système restent
            actives. Aucun fichier n’est modifié ni supprimé.
          </p>
          <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
            <label className="w-full flex-1">
              <span className="sr-only">Dossier à exclure</span>
              <input
                value={exclusionInput}
                onChange={(event) => {
                  setExclusionInput(event.target.value);
                  if (exclusionError) setExclusionError(null);
                }}
                placeholder="Chemin d’un dossier (ex. D:\Games\Privé)"
                spellCheck={false}
                className="w-full rounded-lg border border-white/12 bg-black/25 px-2.5 py-1.5 text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
              />
            </label>
            <button
              type="button"
              onClick={submitExclusion}
              className="shrink-0 rounded-lg border border-white/14 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-white/[0.09]"
            >
              Exclure le dossier
            </button>
          </div>
          {exclusionError ? (
            <p role="alert" className="mt-1.5 text-[11px] text-rose-200">
              {exclusionError}
            </p>
          ) : null}
          {exclusions.length === 0 ? (
            <p className="mt-2 text-[11px] text-ink-muted">Aucune exclusion personnalisée.</p>
          ) : (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {exclusions.map((folder) => (
                <li
                  key={folder}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-white/12 bg-black/20 py-1 pl-2 pr-1 text-[11px] text-ink-secondary"
                >
                  <span className="truncate font-mono">{folder}</span>
                  <button
                    type="button"
                    onClick={() => removeExclusion(folder)}
                    aria-label={`Retirer l’exclusion ${folder}`}
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md hover:bg-white/[0.1] hover:text-ink-primary"
                  >
                    <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-ink-secondary" strokeWidth={1.8} aria-hidden="true" />
              <h2 className="text-sm font-semibold text-ink-primary">Base locale d’apprentissage</h2>
            </div>
            <button
              type="button"
              onClick={() => setShowRules((value) => !value)}
              aria-expanded={showRules}
              className="inline-flex items-center gap-1 rounded-lg border border-white/12 px-2 py-1 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
            >
              {showRules ? 'Réduire' : 'Gérer'}
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${showRules ? 'rotate-180' : ''}`}
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </button>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-secondary">
            {rules.length} règle(s) locale(s) apprise(s) de tes corrections. Elles restent sur cet
            appareil et ne sont jamais publiées pour les autres utilisateurs.
          </p>
          {rules.length > 0 && !showRules ? (
            <p className="mt-1.5 truncate text-[11px] text-ink-muted">
              Dernière : {rules[rules.length - 1].title ?? rules[rules.length - 1].signatureKey} ·{' '}
              {SCAN_CATEGORY_LABELS[rules[rules.length - 1].category]}
            </p>
          ) : null}
          {showRules ? (
            <div className="mt-3 space-y-3">
              {rules.length === 0 ? (
                <p className="text-[11px] text-ink-muted">
                  Aucune règle apprise. Corrige un élément et coche « Mémoriser » pour en créer une.
                </p>
              ) : (
                <ul className="max-h-48 space-y-1 overflow-y-auto">
                  {rules.map((rule) => (
                    <li
                      key={rule.signatureKey}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-black/15 px-2 py-1.5 text-[11px]"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-ink-primary">
                          {rule.title ?? rule.signatureKey.split('|')[0]}
                        </span>
                        <span className="block truncate text-ink-muted">
                          {SCAN_CATEGORY_LABELS[rule.category]} · {rule.signatureKey}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => removeRule(rule.signatureKey)}
                        className="shrink-0 rounded-md border border-white/12 px-2 py-1 text-[10px] font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
                      >
                        Oublier
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setExportText(exportRules());
                    setShowImport(false);
                    setImportError(null);
                  }}
                  className="rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
                >
                  Exporter les règles
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowImport((value) => !value);
                    setImportError(null);
                    setExportText(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
                >
                  <Upload className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  Importer des règles
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  disabled={rules.length === 0 && overrides.length === 0 && localIgnores.length === 0}
                  className="rounded-lg border border-rose-300/20 px-2.5 py-1.5 text-[11px] font-medium text-rose-200 hover:bg-rose-400/10 disabled:opacity-40"
                >
                  Réinitialiser la base locale
                </button>
              </div>
              {exportText !== null ? (
                <div>
                  <label htmlFor="scanner-rules-export" className="block text-[11px] font-medium text-ink-secondary">
                    Règles exportées (copie locale)
                  </label>
                  <textarea
                    id="scanner-rules-export"
                    readOnly
                    value={exportText}
                    rows={4}
                    className="mt-1 w-full rounded-lg border border-white/12 bg-black/25 p-2 font-mono text-[10px] text-ink-secondary outline-none"
                  />
                </div>
              ) : null}
              {showImport ? (
                <div>
                  <label htmlFor="scanner-rules-import" className="block text-[11px] font-medium text-ink-secondary">
                    Règles à importer (format JSON, schéma 1)
                  </label>
                  <textarea
                    id="scanner-rules-import"
                    value={importText}
                    onChange={(event) => {
                      setImportText(event.target.value);
                      if (importError) setImportError(null);
                    }}
                    rows={4}
                    spellCheck={false}
                    placeholder='{"schemaVersion":1,"rules":[]}'
                    className="mt-1 w-full rounded-lg border border-white/12 bg-black/25 p-2 font-mono text-[10px] text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
                  />
                  {importError ? (
                    <p role="alert" className="mt-1 text-[11px] text-rose-200">
                      {importError}
                    </p>
                  ) : null}
                  <button
                    type="button"
                    onClick={handleImport}
                    className="mt-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-accent-contrast hover:opacity-90"
                  >
                    Valider l’import
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => {
          resetKnowledge();
          setConfirmReset(false);
        }}
        title="Réinitialiser la base locale du scanner ?"
        description="Les règles apprises, corrections et décisions locales seront oubliées. Les exclusions de dossiers sont conservées. Aucun fichier n’est touché."
        confirmLabel="Réinitialiser"
        destructive
      />
    </div>
  );
}

function isBrowserOnly(): boolean {
  return typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window);
}
