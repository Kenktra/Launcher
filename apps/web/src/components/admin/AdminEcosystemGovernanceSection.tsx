import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Globe,
  Plus,
  RefreshCw,
  Save,
  Sliders,
  Sparkles,
} from 'lucide-react';
import type {
  BadgeCategory,
  BadgeRarity,
  EasterEggMetricType,
  UniverseThresholdsConfigDto,
} from '@shared/contracts';
import {
  adminEcosystemApi,
  type AdminEcosystemOverviewDto,
} from '@/api/endpoints';

export function AdminEcosystemGovernanceSection({
  onRefreshAudit,
  pushToast,
}: {
  onRefreshAudit: () => Promise<void>;
  pushToast: (t: {
    type: 'success' | 'error' | 'info' | 'warning';
    title: string;
    message?: string;
  }) => void;
}) {
  const [overview, setOverview] = useState<AdminEcosystemOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);

  // New Badge form
  const [badgeTitle, setBadgeTitle] = useState('');
  const [badgeDesc, setBadgeDesc] = useState('');
  const [badgeCategory, setBadgeCategory] = useState<BadgeCategory>('Exploration');
  const [badgeRarity, setBadgeRarity] = useState<BadgeRarity>('rare');
  const [badgeXp, setBadgeXp] = useState(200);
  const [badgeMetric, setBadgeMetric] = useState<EasterEggMetricType>('really_played_games');
  const [badgeThreshold, setBadgeThreshold] = useState(3);

  // New Easter Egg form
  const [eggTitle, setEggTitle] = useState('');
  const [eggHint, setEggHint] = useState('');
  const [eggDesc, setEggDesc] = useState('');
  const [eggOrigin, setEggOrigin] = useState('');
  const [eggXp, setEggXp] = useState(300);
  const [eggKeepHidden, setEggKeepHidden] = useState(true);
  const [eggMetric, setEggMetric] = useState<EasterEggMetricType>('total_play_hours');
  const [eggThreshold, setEggThreshold] = useState(5);

  // Thresholds form
  const [thresholds, setThresholds] = useState<UniverseThresholdsConfigDto>({
    hoursPerWaveLayer: 1.5,
    sessionsPerParticleCluster: 2,
    maxFloatingIslands: 12,
    maxCrystalSpires: 16,
    maxOrbitalParticles: 120,
    enable3DWebGLByDefault: true,
  });

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminEcosystemApi.getOverview();
      setOverview(data);
      setThresholds(data.universeThresholds);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Erreur de chargement Écosystème',
        message: err instanceof Error ? err.message : 'Erreur API',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleCreateBadge = async (e: FormEvent) => {
    e.preventDefault();
    if (!badgeTitle.trim()) return;
    try {
      await adminEcosystemApi.createBadge({
        title: badgeTitle.trim(),
        description: badgeDesc.trim() || 'Badge officiel de la plateforme.',
        category: badgeCategory,
        rarity: badgeRarity,
        xpReward: badgeXp,
        conditionMetric: badgeMetric,
        conditionThreshold: badgeThreshold,
        isActive: true,
      });
      setBadgeTitle('');
      setBadgeDesc('');
      await loadOverview();
      await onRefreshAudit();
      pushToast({
        type: 'success',
        title: 'Badge créé & journalisé dans l’Audit',
        message: `Le badge « ${badgeTitle} » est immédiatement évalué pour tous les joueurs.`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Création impossible',
        message: err instanceof Error ? err.message : 'Erreur serveur',
      });
    }
  };

  const handleToggleBadge = async (id: string, currentActive: boolean) => {
    await adminEcosystemApi.updateBadge(id, { isActive: !currentActive });
    await loadOverview();
    await onRefreshAudit();
    pushToast({
      type: 'info',
      title: 'Statut du badge mis à jour',
    });
  };

  const handleCreateEasterEgg = async (e: FormEvent) => {
    e.preventDefault();
    if (!eggTitle.trim()) return;
    try {
      await adminEcosystemApi.createEasterEgg({
        title: eggTitle.trim(),
        mysteriousHint: eggHint.trim() || 'Un reflet inhabituel traverse le verre liquide...',
        unlockedDescription: eggDesc.trim() || 'Secret découvert par votre exploration.',
        originStory: eggOrigin.trim() || 'Artéfact astral généré dans MY UNIVERSE.',
        rarity: 'secret',
        rewardXp: eggXp,
        keepConditionHiddenUntilUnlocked: eggKeepHidden,
        isActive: true,
        conditions: [{ metric: eggMetric, operator: 'gte', threshold: eggThreshold }],
      });
      setEggTitle('');
      setEggHint('');
      setEggDesc('');
      setEggOrigin('');
      await loadOverview();
      await onRefreshAudit();
      pushToast({
        type: 'success',
        title: 'Easter Egg créé & journalisé',
        message: `Le secret « ${eggTitle} » a été ajouté à DISCOVERIES.`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Création impossible',
        message: err instanceof Error ? err.message : 'Erreur serveur',
      });
    }
  };

  const handleToggleEasterEgg = async (id: string, currentActive: boolean) => {
    await adminEcosystemApi.updateEasterEgg(id, { isActive: !currentActive });
    await loadOverview();
    await onRefreshAudit();
    pushToast({
      type: 'info',
      title: "Statut de l'Easter Egg mis à jour",
    });
  };

  const handleSaveThresholds = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await adminEcosystemApi.updateUniverseThresholds(thresholds);
      await loadOverview();
      await onRefreshAudit();
      pushToast({
        type: 'success',
        title: 'Seuils MY UNIVERSE enregistrés',
        message: 'La génération déterministe 3D/2D a été mise à jour pour tous les profils.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Mise à jour refusée',
        message: err instanceof Error ? err.message : 'Erreur serveur',
      });
    }
  };

  if (loading && !overview) {
    return <div className="h-96 animate-pulse rounded-2xl border border-white/10 bg-surface" />;
  }
  if (!overview) return null;

  return (
    <div className="space-y-6">
      {/* Global Gaming Analytics Overview */}
      <div className="glass-tier-3 rounded-2xl border border-border-subtle p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/[0.08] px-2.5 py-0.5 font-mono text-xs font-semibold text-ink-primary">
              <Globe className="h-3.5 w-3.5" />
              GOUVERNANCE ÉCOSYSTÈME GAMING, BADGES, EASTER EGGS & MY UNIVERSE
            </span>
            <h2 className="mt-1.5 text-lg font-bold text-ink-primary">
              Supervision Globale de l’Activité Joueurs
            </h2>
          </div>

          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/14 bg-elevated px-3 py-1.5 text-xs font-medium text-ink-primary"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Actualiser</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
            <span className="block text-[11px] text-ink-muted">Temps cumulé global</span>
            <span className="mt-1 block font-mono text-xl font-bold text-ink-primary">
              {overview.globalMetrics.totalEffectivePlayHours} h
            </span>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
            <span className="block text-[11px] text-ink-muted">Sessions vérifiées</span>
            <span className="mt-1 block font-mono text-xl font-bold text-ink-primary">
              {overview.globalMetrics.totalRecordedSessions}
            </span>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
            <span className="block text-[11px] text-ink-muted">Niveau moyen</span>
            <span className="mt-1 block font-mono text-xl font-bold text-ink-primary">
              Niv. {overview.globalMetrics.averagePlayerLevel}
            </span>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
            <span className="block text-[11px] text-ink-muted">Badges débloqués</span>
            <span className="mt-1 block font-mono text-xl font-bold text-ink-primary">
              {overview.globalMetrics.totalUnlockedBadges}
            </span>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
            <span className="block text-[11px] text-ink-muted">Secrets découverts</span>
            <span className="mt-1 block font-mono text-xl font-bold text-ink-primary">
              {overview.globalMetrics.totalDiscoveredEasterEggs}
            </span>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
            <span className="block text-[11px] text-ink-muted">Mondes MY UNIVERSE</span>
            <span className="mt-1 block font-mono text-xl font-bold text-ink-primary">
              {overview.globalMetrics.activeUniversesCount}
            </span>
          </div>
        </div>
      </div>

      {/* MY UNIVERSE Deterministic Generation Thresholds Configuration */}
      <form
        onSubmit={(e) => void handleSaveThresholds(e)}
        className="glass-tier-3 rounded-2xl border border-border-subtle p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-ink-primary" />
            <h3 className="text-base font-bold text-ink-primary">
              Paramètres & Seuils de Génération Déterministe MY UNIVERSE
            </h3>
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/[0.14] px-3.5 py-1.5 text-xs font-semibold text-ink-primary hover:bg-white/[0.22]"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Enregistrer les seuils</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-xs text-ink-secondary">Heures / strate de vague</label>
            <input
              type="number"
              step="0.5"
              min="0.5"
              value={thresholds.hoursPerWaveLayer}
              onChange={(e) =>
                setThresholds((p) => ({ ...p, hoursPerWaveLayer: Number(e.target.value) }))
              }
              className="w-full rounded-xl border border-white/14 bg-base px-3 py-1.5 font-mono text-xs text-ink-primary"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-ink-secondary">Sessions / constellation</label>
            <input
              type="number"
              min="1"
              value={thresholds.sessionsPerParticleCluster}
              onChange={(e) =>
                setThresholds((p) => ({
                  ...p,
                  sessionsPerParticleCluster: Number(e.target.value),
                }))
              }
              className="w-full rounded-xl border border-white/14 bg-base px-3 py-1.5 font-mono text-xs text-ink-primary"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-ink-secondary">Max Îles Flottantes</label>
            <input
              type="number"
              min="4"
              max="24"
              value={thresholds.maxFloatingIslands}
              onChange={(e) =>
                setThresholds((p) => ({ ...p, maxFloatingIslands: Number(e.target.value) }))
              }
              className="w-full rounded-xl border border-white/14 bg-base px-3 py-1.5 font-mono text-xs text-ink-primary"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-ink-secondary">Max Cristaux Succès</label>
            <input
              type="number"
              min="4"
              max="32"
              value={thresholds.maxCrystalSpires}
              onChange={(e) =>
                setThresholds((p) => ({ ...p, maxCrystalSpires: Number(e.target.value) }))
              }
              className="w-full rounded-xl border border-white/14 bg-base px-3 py-1.5 font-mono text-xs text-ink-primary"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-ink-secondary">Max Particules Orbitales</label>
            <input
              type="number"
              min="20"
              max="240"
              value={thresholds.maxOrbitalParticles}
              onChange={(e) =>
                setThresholds((p) => ({ ...p, maxOrbitalParticles: Number(e.target.value) }))
              }
              className="w-full rounded-xl border border-white/14 bg-base px-3 py-1.5 font-mono text-xs text-ink-primary"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-ink-secondary">Mode 3D WebGL par défaut</label>
            <select
              value={thresholds.enable3DWebGLByDefault ? 'true' : 'false'}
              onChange={(e) =>
                setThresholds((p) => ({
                  ...p,
                  enable3DWebGLByDefault: e.target.value === 'true',
                }))
              }
              className="w-full rounded-xl border border-white/14 bg-base px-3 py-1.5 text-xs text-ink-primary"
            >
              <option value="true">3D WebGL activé</option>
              <option value="false">2D Liquid Glass par défaut</option>
            </select>
          </div>
        </div>
      </form>

      {/* Badges CRUD + Easter Eggs CRUD */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Badges Management */}
        <div className="glass-tier-3 rounded-2xl border border-border-subtle p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-ink-primary" />
            <h3 className="text-base font-bold text-ink-primary">
              Gestion des Badges ({overview.badges.length})
            </h3>
          </div>

          <form
            onSubmit={(e) => void handleCreateBadge(e)}
            className="grid grid-cols-1 gap-2.5 rounded-xl border border-white/12 bg-black/25 p-3.5 sm:grid-cols-2"
          >
            <input
              type="text"
              required
              value={badgeTitle}
              onChange={(e) => setBadgeTitle(e.target.value)}
              placeholder="Titre du nouveau badge..."
              className="rounded-lg border border-white/14 bg-surface px-2.5 py-1.5 text-xs text-ink-primary"
            />
            <input
              type="text"
              value={badgeDesc}
              onChange={(e) => setBadgeDesc(e.target.value)}
              placeholder="Description..."
              className="rounded-lg border border-white/14 bg-surface px-2.5 py-1.5 text-xs text-ink-primary"
            />
            <select
              value={badgeCategory}
              onChange={(e) => setBadgeCategory(e.target.value as BadgeCategory)}
              className="rounded-lg border border-white/14 bg-surface px-2.5 py-1.5 text-xs text-ink-primary"
            >
              <option value="Exploration">Exploration</option>
              <option value="Expérience">Expérience</option>
              <option value="Progression">Progression</option>
              <option value="Collection">Collection</option>
              <option value="Secrets">Secrets</option>
            </select>
            <select
              value={badgeRarity}
              onChange={(e) => setBadgeRarity(e.target.value as BadgeRarity)}
              className="rounded-lg border border-white/14 bg-surface px-2.5 py-1.5 text-xs text-ink-primary"
            >
              <option value="common">Commun</option>
              <option value="rare">Rare</option>
              <option value="epic">Épique</option>
              <option value="legendary">Légendaire</option>
              <option value="secret">Secret</option>
            </select>
            <select
              value={badgeMetric}
              onChange={(e) => setBadgeMetric(e.target.value as EasterEggMetricType)}
              className="rounded-lg border border-white/14 bg-surface px-2.5 py-1.5 text-xs text-ink-primary"
            >
              <option value="really_played_games">Jeux réellement joués</option>
              <option value="total_play_hours">Heures totales de jeu</option>
              <option value="total_sessions">Nombre de sessions</option>
              <option value="completed_games">Jeux terminés</option>
              <option value="easter_eggs_discovered">Easter Eggs découverts</option>
            </select>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="1"
                value={badgeThreshold}
                onChange={(e) => setBadgeThreshold(Number(e.target.value))}
                className="w-20 rounded-lg border border-white/14 bg-surface px-2 py-1.5 font-mono text-xs text-ink-primary"
                title="Seuil"
              />
              <input
                type="number"
                min="25"
                step="25"
                value={badgeXp}
                onChange={(e) => setBadgeXp(Number(e.target.value))}
                className="w-24 rounded-lg border border-white/14 bg-surface px-2 py-1.5 font-mono text-xs text-ink-primary"
                title="Récompense XP"
              />
              <button
                type="submit"
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-white/25 bg-white/[0.14] px-3 py-1.5 text-xs font-semibold text-ink-primary"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Créer</span>
              </button>
            </div>
          </form>

          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {overview.badges.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/20 p-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-ink-primary">
                    {b.title}{' '}
                    <span className="font-mono text-[11px] text-ink-muted">
                      ({b.category} · +{b.xpReward} XP · seuil: {b.conditionThreshold})
                    </span>
                  </div>
                  <div className="text-[11px] text-ink-secondary">{b.description}</div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleBadge(b.id, b.isActive)}
                  className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] ${
                    b.isActive
                      ? 'border-white/24 bg-white/[0.12] text-ink-primary'
                      : 'border-white/10 bg-white/[0.03] text-ink-muted'
                  }`}
                >
                  {b.isActive ? 'Actif' : 'Inactif'}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Easter Eggs Management */}
        <div className="glass-tier-3 rounded-2xl border border-border-subtle p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-ink-primary" />
            <h3 className="text-base font-bold text-ink-primary">
              Gestion des Easter Eggs & Secrets ({overview.easterEggs.length})
            </h3>
          </div>

          <form
            onSubmit={(e) => void handleCreateEasterEgg(e)}
            className="grid grid-cols-1 gap-2.5 rounded-xl border border-white/12 bg-black/25 p-3.5 sm:grid-cols-2"
          >
            <input
              type="text"
              required
              value={eggTitle}
              onChange={(e) => setEggTitle(e.target.value)}
              placeholder="Nom de l'Easter Egg..."
              className="rounded-lg border border-white/14 bg-surface px-2.5 py-1.5 text-xs text-ink-primary"
            />
            <input
              type="text"
              value={eggHint}
              onChange={(e) => setEggHint(e.target.value)}
              placeholder="Indice mystérieux avant découverte..."
              className="rounded-lg border border-white/14 bg-surface px-2.5 py-1.5 text-xs text-ink-primary"
            />
            <input
              type="text"
              value={eggDesc}
              onChange={(e) => setEggDesc(e.target.value)}
              placeholder="Description une fois découvert..."
              className="rounded-lg border border-white/14 bg-surface px-2.5 py-1.5 text-xs text-ink-primary"
            />
            <input
              type="text"
              value={eggOrigin}
              onChange={(e) => setEggOrigin(e.target.value)}
              placeholder="Origine & effet dans MY UNIVERSE..."
              className="rounded-lg border border-white/14 bg-surface px-2.5 py-1.5 text-xs text-ink-primary"
            />
            <div className="flex items-center gap-2">
              <select
                value={eggMetric}
                onChange={(e) => setEggMetric(e.target.value as EasterEggMetricType)}
                className="flex-1 rounded-lg border border-white/14 bg-surface px-2 py-1.5 text-xs text-ink-primary"
              >
                <option value="total_play_hours">Heures de jeu</option>
                <option value="really_played_games">Jeux joués</option>
                <option value="universe_zones_explored">Zones MY UNIVERSE</option>
                <option value="genres_explored">Genres explorés</option>
              </select>
              <input
                type="number"
                min="1"
                value={eggThreshold}
                onChange={(e) => setEggThreshold(Number(e.target.value))}
                className="w-16 rounded-lg border border-white/14 bg-surface px-2 py-1.5 font-mono text-xs text-ink-primary"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs text-ink-secondary">
                <input
                  type="checkbox"
                  checked={eggKeepHidden}
                  onChange={(e) => setEggKeepHidden(e.target.checked)}
                />
                <span>Masquer condition</span>
              </label>
              <input
                type="number"
                min="50"
                step="50"
                value={eggXp}
                onChange={(e) => setEggXp(Number(e.target.value))}
                className="w-20 rounded-lg border border-white/14 bg-surface px-2 py-1.5 font-mono text-xs text-ink-primary"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg border border-white/25 bg-white/[0.14] px-3 py-1.5 text-xs font-semibold text-ink-primary"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Créer</span>
              </button>
            </div>
          </form>

          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {overview.easterEggs.map((egg) => (
              <div
                key={egg.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/20 p-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2 font-semibold text-ink-primary">
                    <span>{egg.title}</span>
                    <span className="font-mono text-[11px] text-ink-muted">
                      (+{egg.rewardXp} XP · {egg.conditions.length} condition(s))
                    </span>
                  </div>
                  <div className="text-[11px] text-ink-secondary">{egg.mysteriousHint}</div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleEasterEgg(egg.id, egg.isActive)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-[11px] ${
                    egg.isActive
                      ? 'border-white/24 bg-white/[0.12] text-ink-primary'
                      : 'border-white/10 bg-white/[0.03] text-ink-muted'
                  }`}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  <span>{egg.isActive ? 'Actif' : 'Inactif'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
