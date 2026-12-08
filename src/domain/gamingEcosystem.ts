import type {
  ActivePlayCalculationRule,
  BadgeDefinitionDto,
  EasterEggDefinitionDto,
  EasterEggMetricType,
  LevelMilestoneDto,
  PlayerBadgeStatusDto,
  PlayerEasterEggDiscoveryDto,
  PlayerPrivacySettingsDto,
  PlayerUniverseStateDto,
  UniverseStructureNodeDto,
  UniverseThresholdsConfigDto,
} from '../../shared/contracts/index';

export interface PlayerProgressionMetricsInput {
  reallyPlayedGamesCount: number;
  launchedGamesCount?: number;
  totalEffectiveHours: number;
  totalSessionsCount: number;
  completedGamesCount: number;
  achievementsUnlockedCount: number;
  genresExploredCount: number;
  accountAgeDays: number;
  easterEggsDiscoveredCount: number;
  badgesUnlockedCount: number;
  universeZonesExplored: number;
  hasNightSession: boolean;
  playerLevel: number;
}

export const DEFAULT_PRIVACY_SETTINGS: PlayerPrivacySettingsDto = {
  profileVisibility: 'private',
  playTimeVisibility: 'private',
  gamesStatsVisibility: 'private',
  badgesVisibility: 'private',
  easterEggsVisibility: 'private',
  universeVisibility: 'private',
  activityFeedVisibility: 'private',
  shareLiveActivity: false,
  activityVisibility: 'private',
  statisticsVisibility: 'private',
  allowFriendRequests: 'everyone',
  activeTimeRule: 'balanced_5m_grace',
};

export const DEFAULT_UNIVERSE_THRESHOLDS: UniverseThresholdsConfigDto = {
  hoursPerWaveLayer: 1.5,
  sessionsPerParticleCluster: 2,
  maxFloatingIslands: 12,
  maxCrystalSpires: 16,
  maxOrbitalParticles: 120,
  enable3DWebGLByDefault: true,
  gamesPerIslandStructure: 1,
  hoursPerWorldDepthTier: 5,
  sessionsPerParticleWave: 3,
  completedGamesPerPortal: 1,
  achievementsPerCrystal: 2,
  maxVisibleStructures: 36,
  enable3DByDefault: true,
};

export const LEVEL_MILESTONES: Omit<LevelMilestoneDto, 'reachedAt'>[] = [
  {
    level: 1,
    title: 'Initié du Verre Liquide',
    titleRank: 'Initié du Verre Liquide',
    minXp: 0,
    requiredXp: 0,
    rewardDescription: 'Noyau originel de votre espace joueur et premières ondes calmes.',
  },
  {
    level: 2,
    title: 'Éclaireur Orbital',
    titleRank: 'Éclaireur Orbital',
    minXp: 350,
    requiredXp: 350,
    rewardDescription: 'Déblocage des formations flottantes de palier 1.',
  },
  {
    level: 3,
    title: 'Cartographe des Cristaux',
    titleRank: 'Cartographe des Cristaux',
    minXp: 850,
    requiredXp: 850,
    rewardDescription: 'Réfraction caustique enrichie dans votre espace joueur.',
  },
  {
    level: 4,
    title: 'Architecte Polyvalent',
    titleRank: 'Architecte Polyvalent',
    minXp: 1500,
    requiredXp: 1500,
    rewardDescription: 'Anneaux géométriques de diversité et nouvelles couches d’horizon.',
  },
  {
    level: 5,
    title: 'Gardien des Portails',
    titleRank: 'Gardien des Portails',
    minXp: 2400,
    requiredXp: 2400,
    rewardDescription: 'Ouverture des arches dimensionnelles et courants de particules.',
  },
  {
    level: 6,
    title: 'Maître des Abysses',
    titleRank: 'Maître des Abysses',
    minXp: 3600,
    requiredXp: 3600,
    rewardDescription: 'Atmosphère volumétrique profonde et reflets prismatiques.',
  },
  {
    level: 7,
    title: 'Souverain de la Nébuleuse',
    titleRank: 'Souverain de la Nébuleuse',
    minXp: 5200,
    requiredXp: 5200,
    rewardDescription: 'Sanctuaire cosmique complet et aura légendaire.',
  },
  {
    level: 8,
    title: 'Oracle du Launcher',
    titleRank: 'Oracle du Launcher',
    minXp: 7500,
    requiredXp: 7500,
    rewardDescription: 'Résonance cristalline maximale et reliques astrales.',
  },
];

export const DEFAULT_BADGE_DEFINITIONS: BadgeDefinitionDto[] = [
  {
    id: 'badge-explorer-1',
    code: 'EXPLORER_INITIATE',
    title: 'Explorateur',
    description: 'Jouer réellement à au moins 2 jeux différents dans le launcher.',
    category: 'Exploration',
    rarity: 'common',
    iconName: 'Compass',
    xpReward: 150,
    rewardXp: 150,
    isSecret: false,
    isActive: true,
    isEnabled: true,
    conditionMetric: 'really_played_games',
    metric: 'really_played_games',
    conditionThreshold: 2,
    targetValue: 2,
  },
  {
    id: 'badge-polyvalent',
    code: 'POLYVALENT_MIND',
    title: 'Polyvalent',
    description: 'Jouer à des jeux issus d’au moins 3 catégories ou genres différents.',
    category: 'Exploration',
    rarity: 'rare',
    iconName: 'Layers',
    xpReward: 280,
    rewardXp: 280,
    isSecret: false,
    isActive: true,
    isEnabled: true,
    conditionMetric: 'genres_explored',
    metric: 'genres_explored',
    conditionThreshold: 3,
    targetValue: 3,
  },
  {
    id: 'badge-cartographer',
    code: 'UNIVERSE_CARTOGRAPHER',
    title: 'Cartographe Stellaire',
    description: 'Explorer au moins 3 structures distinctes de votre monde votre espace joueur.',
    category: 'Exploration',
    rarity: 'epic',
    iconName: 'Globe',
    xpReward: 350,
    rewardXp: 350,
    isSecret: false,
    isActive: true,
    isEnabled: true,
    conditionMetric: 'universe_zones_explored',
    metric: 'universe_zones_explored',
    conditionThreshold: 3,
    targetValue: 3,
  },
  {
    id: 'badge-fidele',
    code: 'LOYAL_PILOT',
    title: 'Fidèle',
    description: 'Compléter au moins 8 sessions de jeu vérifiées.',
    category: 'Expérience',
    rarity: 'common',
    iconName: 'Repeat',
    xpReward: 180,
    rewardXp: 180,
    isSecret: false,
    isActive: true,
    isEnabled: true,
    conditionMetric: 'total_sessions',
    metric: 'total_sessions',
    conditionThreshold: 8,
    targetValue: 8,
  },
  {
    id: 'badge-marathonien',
    code: 'MARATHON_RUNNER',
    title: 'Marathonien',
    description: 'Cumuler au moins 8 heures de temps de jeu effectif vérifié.',
    category: 'Expérience',
    rarity: 'rare',
    iconName: 'Clock',
    xpReward: 320,
    rewardXp: 320,
    isSecret: false,
    isActive: true,
    isEnabled: true,
    conditionMetric: 'total_play_hours',
    metric: 'total_play_hours',
    conditionThreshold: 8,
    targetValue: 8,
  },
  {
    id: 'badge-veteran',
    code: 'VETERAN_GUARDIAN',
    title: 'Vétéran',
    description: 'Atteindre 25 sessions vérifiées sur la plateforme.',
    category: 'Expérience',
    rarity: 'epic',
    iconName: 'Shield',
    xpReward: 450,
    rewardXp: 450,
    isSecret: false,
    isActive: true,
    isEnabled: true,
    conditionMetric: 'total_sessions',
    metric: 'total_sessions',
    conditionThreshold: 25,
    targetValue: 25,
  },
  {
    id: 'badge-first-victory',
    code: 'FIRST_COMPLETION',
    title: 'Conquérant',
    description: 'Terminer intégralement au moins 1 jeu fournissant une télémétrie de complétion.',
    category: 'Progression',
    rarity: 'rare',
    iconName: 'Award',
    xpReward: 300,
    rewardXp: 300,
    isSecret: false,
    isActive: true,
    isEnabled: true,
    conditionMetric: 'completed_games',
    metric: 'completed_games',
    conditionThreshold: 1,
    targetValue: 1,
  },
  {
    id: 'badge-master-finisher',
    code: 'GRAND_COMPLETIONIST',
    title: 'Maître des Mondes',
    description: 'Terminer au moins 3 jeux différents du catalogue.',
    category: 'Progression',
    rarity: 'legendary',
    iconName: 'Trophy',
    xpReward: 650,
    rewardXp: 650,
    isSecret: false,
    isActive: true,
    isEnabled: true,
    conditionMetric: 'completed_games',
    metric: 'completed_games',
    conditionThreshold: 3,
    targetValue: 3,
  },
  {
    id: 'badge-collectionneur',
    code: 'COLLECTOR_PRIME',
    title: 'Architecte des Mondes',
    description: 'Jouer réellement à au moins 4 titres du catalogue.',
    category: 'Collection',
    rarity: 'rare',
    iconName: 'Library',
    xpReward: 350,
    rewardXp: 350,
    isSecret: false,
    isActive: true,
    isEnabled: true,
    conditionMetric: 'really_played_games',
    metric: 'really_played_games',
    conditionThreshold: 4,
    targetValue: 4,
  },
  {
    id: 'badge-mysterieux',
    code: 'MYSTERIOUS_SEEKER',
    title: 'Mystérieux',
    description: 'Découvrir au moins 2 Easter Eggs cachés dans l’écosystème Liquid Glass.',
    category: 'Secrets',
    rarity: 'secret',
    iconName: 'Sparkles',
    xpReward: 500,
    rewardXp: 500,
    isSecret: true,
    isActive: true,
    isEnabled: true,
    conditionMetric: 'unlocked_badges',
    metric: 'unlocked_badges',
    conditionThreshold: 5,
    targetValue: 5,
  },
];

export const DEFAULT_EASTER_EGG_DEFINITIONS: EasterEggDefinitionDto[] = [
  {
    id: 'egg-first-ripple',
    code: 'FIRST_GLASS_RIPPLE',
    title: 'L’Onde Primordiale',
    mysteriousHint: 'Une première vibration apparaît lorsque le verre rencontre son premier monde...',
    unlockedDescription:
      'Débloqué en jouant réellement à votre premier jeu. Une arche d’onde cristalline parcourt désormais la base de votre espace joueur.',
    revealedDescription:
      'Débloqué en jouant réellement à votre premier jeu. Une arche d’onde cristalline parcourt désormais la base de votre espace joueur.',
    originStory: 'Genèse du noyau Liquid Glass — première interaction vérifiée.',
    category: 'Paysage',
    rarity: 'common',
    isCombinedSecret: false,
    keepConditionHiddenUntilUnlocked: false,
    conditions: [{ metric: 'really_played_games', operator: 'gte', threshold: 1, targetValue: 1 }],
    rewardXp: 120,
    visualEffectKey: 'silver_horizon_wave',
    rewardUniverseNodeKind: 'fluid_wave_ridge',
    rewardVisualEffect: 'Onde spéculaire argentée au niveau de l’horizon zéro',
    isActive: true,
    isEnabled: true,
    globalUnlockCount: 4,
  },
  {
    id: 'egg-triad-archipelago',
    code: 'TRIAD_ARCHIPELAGO',
    title: 'Archipel de la Triade',
    mysteriousHint: 'Trois horizons distincts doivent s’éveiller pour stabiliser la dérive...',
    unlockedDescription:
      'Débloqué après avoir joué à au moins 3 jeux différents. Trois îles en verre dépoli lévitent en formation orbitale.',
    revealedDescription:
      'Débloqué après avoir joué à au moins 3 jeux différents. Trois îles en verre dépoli lévitent en formation orbitale.',
    originStory: 'Résonance multi-titres détectée par le suivi automatique.',
    category: 'Paysage',
    rarity: 'rare',
    isCombinedSecret: false,
    keepConditionHiddenUntilUnlocked: false,
    conditions: [{ metric: 'really_played_games', operator: 'gte', threshold: 3, targetValue: 3 }],
    rewardXp: 240,
    visualEffectKey: 'triad_orbital_islands',
    rewardUniverseNodeKind: 'floating_island',
    rewardVisualEffect: 'Archipel orbital à trois îles réfractives',
    isActive: true,
    isEnabled: true,
    globalUnlockCount: 3,
  },
  {
    id: 'egg-night-owl',
    code: 'NEBULA_ECHO_NOCTURNE',
    title: 'Écho de la Nébuleuse',
    mysteriousHint: 'Certaines fréquences ne résonnent qu’après la tombée de la nuit...',
    unlockedDescription:
      'Débloqué après avoir joué durant une session nocturne (entre 22h et 4h UTC). Un halo argenté illumine votre voûte céleste.',
    revealedDescription:
      'Débloqué après avoir joué durant une session nocturne (entre 22h et 4h UTC). Un halo argenté illumine votre voûte céleste.',
    originStory: 'Veille nocturne enregistrée par le moteur de sessions.',
    category: 'Constellation',
    rarity: 'rare',
    isCombinedSecret: false,
    keepConditionHiddenUntilUnlocked: true,
    conditions: [{ metric: 'night_session', operator: 'gte', threshold: 1, targetValue: 1 }],
    rewardXp: 260,
    visualEffectKey: 'nocturnal_nebula_ring',
    rewardUniverseNodeKind: 'particle_constellation',
    rewardVisualEffect: 'Couronne nocturne de micro-particules spéculaires',
    isActive: true,
    isEnabled: true,
    globalUnlockCount: 3,
  },
  {
    id: 'egg-caustic-prism',
    code: 'CAUSTIC_PRISM_10H',
    title: 'Prisme des Dix Heures',
    mysteriousHint: 'La lumière ne traverse la matière profonde qu’après une longue contemplation...',
    unlockedDescription:
      'Débloqué après 10 heures de temps de jeu effectif cumulé. Un prisme vertical projette des caustiques lumineuses sur le relief.',
    revealedDescription:
      'Débloqué après 10 heures de temps de jeu effectif cumulé. Un prisme vertical projette des caustiques lumineuses sur le relief.',
    originStory: 'Accumulation temporelle vérifiée (≥ 10h effectives).',
    category: 'Cristal',
    rarity: 'epic',
    isCombinedSecret: false,
    keepConditionHiddenUntilUnlocked: true,
    conditions: [{ metric: 'total_play_hours', operator: 'gte', threshold: 10, targetValue: 10 }],
    rewardXp: 380,
    visualEffectKey: 'caustic_prism_spire',
    rewardUniverseNodeKind: 'crystal_spire',
    rewardVisualEffect: 'Flèche cristalline à haute dispersion optique (IOR 2.1)',
    isActive: true,
    isEnabled: true,
    globalUnlockCount: 2,
  },
  {
    id: 'egg-astral-stargate',
    code: 'ASTRAL_STARGATE_PORTAL',
    title: 'Portail de la Citadelle',
    mysteriousHint: 'Seul celui qui mène une campagne jusqu’à son terme voit l’anneau s’illuminer...',
    unlockedDescription:
      'Débloqué en terminant au moins un jeu compatible. Un portail torique en verre liquide s’ouvre au sommet de l’archipel.',
    revealedDescription:
      'Débloqué en terminant au moins un jeu compatible. Un portail torique en verre liquide s’ouvre au sommet de l’archipel.',
    originStory: 'Télémétrie de complétion à 100% reçue d’un jeu certifié.',
    category: 'Portail',
    rarity: 'epic',
    isCombinedSecret: false,
    keepConditionHiddenUntilUnlocked: true,
    conditions: [{ metric: 'completed_games', operator: 'gte', threshold: 1, targetValue: 1 }],
    rewardXp: 420,
    visualEffectKey: 'dimensional_stargate_arc',
    rewardUniverseNodeKind: 'stargate_portal',
    rewardVisualEffect: 'Anneau dimensionnel actif à double rotation',
    isActive: true,
    isEnabled: true,
    globalUnlockCount: 2,
  },
  {
    id: 'egg-combined-nexus',
    code: 'NEXUS_LIQUID_RELIC',
    title: 'Relique de la Convergence Astrale',
    mysteriousHint:
      'Secret combiné : la diversité des genres, la persévérance des sessions et la profondeur du temps doivent s’aligner simultanément...',
    unlockedDescription:
      'Easter Egg combiné débloqué ! Vous avez réuni au moins 3 jeux joués, 3 genres différents, 8 heures actives et 10 sessions. La Relique Octaédrique trône au zénith de votre espace joueur.',
    revealedDescription:
      'Easter Egg combiné débloqué ! Vous avez réuni au moins 3 jeux joués, 3 genres différents, 8 heures actives et 10 sessions. La Relique Octaédrique trône au zénith de votre espace joueur.',
    originStory: 'Alignement simultané de 4 métriques majeures dans votre espace joueur.',
    category: 'Relique Combinée',
    rarity: 'secret',
    isCombinedSecret: true,
    keepConditionHiddenUntilUnlocked: true,
    conditions: [
      { metric: 'really_played_games', operator: 'gte', threshold: 3, targetValue: 3 },
      { metric: 'genres_explored', operator: 'gte', threshold: 3, targetValue: 3 },
      { metric: 'total_play_hours', operator: 'gte', threshold: 8, targetValue: 8 },
      { metric: 'total_sessions', operator: 'gte', threshold: 10, targetValue: 10 },
    ],
    rewardXp: 750,
    visualEffectKey: 'astral_convergence_relic',
    rewardUniverseNodeKind: 'secret_artifact',
    rewardVisualEffect: 'Octaèdre gyroscopique multi-anneaux au zénith du monde 3D',
    isActive: true,
    isEnabled: true,
    globalUnlockCount: 1,
  },
];

/**
 * Règle de calcul du temps de jeu effectif :
 * - 'strict_focus' : compte uniquement les secondes où la fenêtre du jeu est active/au premier plan.
 * - 'balanced_5m_grace' (par défaut) : compte tout le temps actif + jusqu'à 300s (5 min) de pause en arrière-plan par session.
 * - 'all_open_time' : compte l'intégralité du temps d'ouverture du processus/iframe.
 */
export function calculateEffectivePlaySeconds(
  activePlaySeconds: number,
  backgroundSeconds: number,
  rule: ActivePlayCalculationRule = 'balanced_5m_grace',
): number {
  const safeActive = Math.max(0, Math.round(activePlaySeconds));
  const safeBg = Math.max(0, Math.round(backgroundSeconds));

  if (rule === 'strict_focus') {
    return safeActive;
  }
  if (rule === 'all_open_time') {
    return safeActive + safeBg;
  }
  // balanced_5m_grace: active time + up to 300 seconds of background pause grace
  return safeActive + Math.min(300, safeBg);
}

export function getMetricValue(
  metrics: PlayerProgressionMetricsInput,
  metricKey: EasterEggMetricType,
): number {
  switch (metricKey) {
    case 'really_played_games':
      return metrics.reallyPlayedGamesCount;
    case 'launched_games':
      return metrics.launchedGamesCount ?? metrics.reallyPlayedGamesCount;
    case 'total_play_hours':
      return Number(metrics.totalEffectiveHours.toFixed(2));
    case 'total_sessions':
      return metrics.totalSessionsCount;
    case 'completed_games':
      return metrics.completedGamesCount;
    case 'achievements_unlocked':
      return metrics.achievementsUnlockedCount;
    case 'unlocked_badges':
      return metrics.badgesUnlockedCount;
    case 'genres_explored':
    case 'categories_played':
      return metrics.genresExploredCount;
    case 'long_sessions':
      return Math.floor(metrics.totalSessionsCount / 3);
    case 'account_age_days':
    case 'account_days':
      return metrics.accountAgeDays;
    case 'universe_zones_explored':
      return metrics.universeZonesExplored;
    case 'night_session':
      return metrics.hasNightSession ? 1 : 0;
    case 'player_level':
      return metrics.playerLevel;
    default:
      return 0;
  }
}

export function formatMetricLabel(metric: EasterEggMetricType): string {
  switch (metric) {
    case 'really_played_games':
      return 'Jeux réellement joués';
    case 'launched_games':
      return 'Jeux découverts';
    case 'total_play_hours':
      return 'Heures de jeu actif';
    case 'total_sessions':
      return 'Sessions enregistrées';
    case 'completed_games':
      return 'Jeux terminés';
    case 'achievements_unlocked':
      return 'Succès débloqués';
    case 'unlocked_badges':
      return 'Badges débloqués';
    case 'genres_explored':
    case 'categories_played':
      return 'Genres explorés';
    case 'long_sessions':
      return 'Sessions approfondies';
    case 'account_age_days':
    case 'account_days':
      return 'Jours d’ancienneté';
    case 'universe_zones_explored':
      return 'Zones explorées';
    case 'night_session':
      return 'Session nocturne (22h-4h UTC)';
    case 'player_level':
      return 'Niveau joueur';
  }
}

export function evaluatePlayerBadges(
  definitions: BadgeDefinitionDto[],
  metrics: PlayerProgressionMetricsInput,
  existingUnlockTimestamps: Map<string, string> = new Map(),
): PlayerBadgeStatusDto[] {
  const nowIso = new Date().toISOString();
  return definitions
    .filter((d) => d.isActive !== false && d.isEnabled !== false)
    .map((def) => {
      const metric = def.conditionMetric || def.metric || 'really_played_games';
      const threshold = Math.max(1, def.conditionThreshold ?? def.targetValue ?? 1);
      const xpReward = def.xpReward ?? def.rewardXp ?? 100;
      const currentValue = getMetricValue(metrics, metric);
      const prevTs = existingUnlockTimestamps.get(def.id);
      const isUnlocked = currentValue >= threshold || Boolean(prevTs);
      const progressPercent = Math.min(
        100,
        Math.max(0, Math.round((currentValue / threshold) * 100)),
      );

      return {
        id: def.id,
        badgeId: def.id,
        code: def.code,
        title: def.title,
        description: def.description,
        category: def.category,
        rarity: def.rarity,
        iconName: def.iconName,
        xpReward,
        rewardXp: xpReward,
        isSecret: def.isSecret,
        isUnlocked,
        unlockedAt: isUnlocked ? prevTs || nowIso : null,
        currentValue,
        conditionThreshold: threshold,
        targetValue: threshold,
        progressPercent: isUnlocked ? 100 : progressPercent,
      };
    });
}

export function evaluatePlayerEasterEggs(
  definitions: EasterEggDefinitionDto[],
  metrics: PlayerProgressionMetricsInput,
  existingDiscoveries: Map<string, string> = new Map(),
): PlayerEasterEggDiscoveryDto[] {
  const nowIso = new Date().toISOString();
  return definitions
    .filter((d) => d.isActive !== false && d.isEnabled !== false)
    .map((def) => {
      const conditionProgresses = def.conditions.map((cond) => {
        const threshold = Math.max(1, cond.threshold ?? cond.targetValue ?? 1);
        const current = getMetricValue(metrics, cond.metric);
        const satisfied = current >= threshold;
        const pct = Math.min(100, Math.round((current / threshold) * 100));
        return { satisfied, pct, cond, threshold, current };
      });

      const allSatisfied =
        conditionProgresses.length > 0 && conditionProgresses.every((c) => c.satisfied);
      const prevTs = existingDiscoveries.get(def.id);
      const isDiscovered = allSatisfied || Boolean(prevTs);

      const avgProgress =
        conditionProgresses.length > 0
          ? Math.round(
              conditionProgresses.reduce((acc, item) => acc + item.pct, 0) /
                conditionProgresses.length,
            )
          : 0;

      const hideDetails = def.keepConditionHiddenUntilUnlocked && !isDiscovered;

      const summaryStr = hideDetails
        ? null
        : def.conditions
            .map(
              (c) =>
                `${formatMetricLabel(c.metric)} ≥ ${c.threshold ?? c.targetValue ?? 1}`,
            )
            .join(' + ');

      return {
        id: def.id,
        eggId: def.id,
        code: def.code,
        title: def.title,
        rarity: def.rarity,
        isDiscovered,
        discoveredAt: isDiscovered ? prevTs || nowIso : null,
        mysteriousHint: def.mysteriousHint,
        unlockedDescription: def.unlockedDescription || def.revealedDescription || def.mysteriousHint,
        originStory: def.originStory || 'Synchronisation automatique votre espace joueur',
        rewardXp: def.rewardXp,
        visualEffectKey: def.visualEffectKey || 'astral_shard',
        keepConditionHiddenUntilUnlocked: def.keepConditionHiddenUntilUnlocked,
        progressPercent: hideDetails ? null : isDiscovered ? 100 : avgProgress,
        conditionSummary: summaryStr,
        conditionsSummary: summaryStr,
      };
    });
}

export function computePlayerXpAndLevel(metrics: PlayerProgressionMetricsInput): {
  totalXp: number;
  level: number;
  title: string;
  titleRank: string;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
  levelProgressPercent: number;
  levelHistory: LevelMilestoneDto[];
} {
  // Healthy XP model: values discovery, genre diversity, completions, badges, and secrets
  const discoveryXp = metrics.reallyPlayedGamesCount * 240;
  const diversityXp = metrics.genresExploredCount * 180;
  const completionXp = metrics.completedGamesCount * 380;
  const achievementsXp = metrics.achievementsUnlockedCount * 65;
  const sessionConsistencyXp = Math.min(1200, metrics.totalSessionsCount * 30);
  const healthyPlayTimeXp = Math.min(1500, Math.round(metrics.totalEffectiveHours * 70));
  const badgesXp = metrics.badgesUnlockedCount * 210;
  const secretsXp = metrics.easterEggsDiscoveredCount * 280;

  const totalXp =
    discoveryXp +
    diversityXp +
    completionXp +
    achievementsXp +
    sessionConsistencyXp +
    healthyPlayTimeXp +
    badgesXp +
    secretsXp;

  let currentMilestone = LEVEL_MILESTONES[0];
  let nextMilestone = LEVEL_MILESTONES[1] || LEVEL_MILESTONES[0];

  for (let i = 0; i < LEVEL_MILESTONES.length; i++) {
    const m = LEVEL_MILESTONES[i];
    if (totalXp >= m.minXp) {
      currentMilestone = m;
      nextMilestone = LEVEL_MILESTONES[i + 1] || {
        level: m.level + 1,
        title: 'Transcendance Cristalline',
        titleRank: 'Transcendance Cristalline',
        minXp: m.minXp + 3000,
        requiredXp: m.minXp + 3000,
        rewardDescription: 'Expansion infinie de votre espace joueur.',
      };
    }
  }

  const span = Math.max(1, nextMilestone.minXp - currentMilestone.minXp);
  const intoLevel = Math.max(0, totalXp - currentMilestone.minXp);
  const progressPercent = Math.min(100, Math.round((intoLevel / span) * 100));

  const levelHistory: LevelMilestoneDto[] = LEVEL_MILESTONES.map((m) => ({
    ...m,
    reachedAt:
      totalXp >= m.minXp
        ? new Date(Date.now() - (8 - m.level) * 86_400_000).toISOString()
        : null,
  }));

  return {
    totalXp,
    level: currentMilestone.level,
    title: currentMilestone.title,
    titleRank: currentMilestone.title,
    currentLevelXp: currentMilestone.minXp,
    nextLevelXp: nextMilestone.minXp,
    progressPercent,
    levelProgressPercent: progressPercent,
    levelHistory,
  };
}

/**
 * Deterministic hex hash from string so identical player stats always produce the exact same 3D world layout
 */
export function deterministicSeedHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash >>> 0).toString(16).padStart(8, '0');
}

function seededUnit(seedNum: number, index: number): number {
  const x = Math.sin(seedNum * 0.0001 + index * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

export interface DeterministicUniverseInput {
  userId: string;
  accountAgeDays: number;
  totalEffectiveHours: number;
  totalSessionsCount: number;
  completedGamesCount: number;
  achievementsUnlockedCount: number;
  genresExploredCount: number;
  discoveredEasterEggs: Array<{ id: string; title: string }>;
  playedGames: Array<{
    gameId: string;
    slug: string;
    title: string;
    category: string;
    effectivePlaySeconds: number;
    sessionsCount: number;
    isCompleted: boolean;
  }>;
  thresholds?: UniverseThresholdsConfigDto;
  preferredRenderMode?: '3d' | '2d';
  cameraAutoRotate?: boolean;
  ambientPreset?: 'liquid_chrome' | 'obsidian_nebula' | 'crystalline_frost';
}

/**
 * Generates the player's deterministic votre espace joueur state from their real gaming statistics
 */
export function generateDeterministicUniverse(
  params: DeterministicUniverseInput,
): PlayerUniverseStateDto {
  const thresholds = params.thresholds ?? DEFAULT_UNIVERSE_THRESHOLDS;
  const reallyPlayedGames = params.playedGames.filter((g) => g.effectivePlaySeconds >= 60);

  const seedPayload = [
    params.userId,
    reallyPlayedGames.length,
    Math.round(params.totalEffectiveHours * 10),
    params.totalSessionsCount,
    params.completedGamesCount,
    params.achievementsUnlockedCount,
    params.discoveredEasterEggs.length,
  ].join(':');
  const seedHash = deterministicSeedHash(seedPayload);
  const seedNum = parseInt(seedHash, 16);
  const totalHours = Number(params.totalEffectiveHours.toFixed(1));

  const scorePoints =
    reallyPlayedGames.length * 2 +
    Math.floor(totalHours / 3) +
    Math.floor(params.totalSessionsCount / 5) +
    params.completedGamesCount * 3 +
    params.discoveredEasterEggs.length * 2;

  const evolutionStage = Math.min(7, Math.max(1, 1 + Math.floor(scorePoints / 4)));
  const stageTitles: Record<number, string> = {
    1: 'Stade I — Horizon Calme & Onde Originelle',
    2: 'Stade II — Éveil des Premières Formations',
    3: 'Stade III — Archipel de Verre Réfractif',
    4: 'Stade IV — Vallée des Cristaux & Courants Orbitaux',
    5: 'Stade V — Sanctuaire des Portails Stellaires',
    6: 'Stade VI — Citadelle Prismatique Multi-Couches',
    7: 'Stade VII — Nébuleuse Souveraine & Reliques Astrales',
  };

  const nowIso = new Date().toISOString();
  const structures: UniverseStructureNodeDto[] = [];

  // 1. Central Core Monolith representing Account Age & Identity
  structures.push({
    id: 'core-monolith',
    category: 'geometric_monolith',
    kind: 'geometric_monolith',
    title: 'Noyau Originel du Compte',
    name: 'Noyau Originel du Compte',
    subtitle: `Ancienneté & Stratification (${params.accountAgeDays} jours)`,
    description:
      'Monolithe central en verre réfractif dont la hauteur et la stratification géométrique évoluent avec l’ancienneté de votre compte et votre stade d’évolution.',
    statLabel: 'Ancienneté du profil',
    statValueFormatted: `${params.accountAgeDays} j • Stade ${evolutionStage}`,
    rarity: evolutionStage >= 5 ? 'epic' : 'rare',
    position: [0, 1.2, 0],
    scale: Number((1.15 + Math.min(0.65, params.accountAgeDays * 0.015)).toFixed(2)),
    rotationSpeed: 0.22,
    orbitRadius: 0,
    orbitAngle: 0,
    elevationY: 1.2,
    colorTone: 'primary',
    unlockedAt: new Date(Date.now() - params.accountAgeDays * 86_400_000).toISOString(),
  });

  // 2. Floating Islands: 1 per really played game
  reallyPlayedGames.slice(0, thresholds.maxFloatingIslands).forEach((game, idx) => {
    const angle = (idx / Math.max(1, reallyPlayedGames.length)) * Math.PI * 2 + 0.35;
    const radius = 5.4 + (idx % 3) * 2.1;
    const x = Number((Math.cos(angle) * radius).toFixed(2));
    const z = Number((Math.sin(angle) * radius).toFixed(2));
    const y = Number((0.4 + seededUnit(seedNum, idx + 10) * 1.4).toFixed(2));
    const gameHours = (game.effectivePlaySeconds / 3600).toFixed(1);

    structures.push({
      id: `island-${game.slug}`,
      category: 'floating_island',
      kind: 'floating_island',
      title: `Île — ${game.title}`,
      name: `Île — ${game.title}`,
      subtitle: `Formation liée au jeu (${game.category})`,
      description: `Île flottante matérialisée par votre temps de jeu réel sur ${game.title}. Son volume grandit à chaque nouvelle session.`,
      statLabel: `Temps & sessions (${game.title})`,
      statValueFormatted: `${gameHours} h • ${game.sessionsCount} sess.`,
      linkedGameId: game.gameId,
      linkedGameSlug: game.slug,
      rarity:
        game.effectivePlaySeconds >= 14400
          ? 'epic'
          : game.effectivePlaySeconds >= 3600
            ? 'rare'
            : 'common',
      position: [x, y, z],
      scale: Number((0.95 + Math.min(0.85, game.effectivePlaySeconds / 18000)).toFixed(2)),
      rotationSpeed: 0.12 + (idx % 3) * 0.04,
      orbitRadius: radius,
      orbitAngle: angle,
      elevationY: y,
      colorTone: idx % 2 === 0 ? 'primary' : 'secondary',
      unlockedAt: new Date(Date.now() - (idx + 1) * 3600_000 * 12).toISOString(),
    });
  });

  // 3. Fluid Wave Ridges: Depth & scale driven by Total Play Hours
  const waveComplexityLayers = Math.max(
    1,
    Math.min(7, Math.ceil(totalHours / Math.max(0.5, thresholds.hoursPerWaveLayer))),
  );
  for (let w = 0; w < Math.min(5, waveComplexityLayers); w++) {
    const angle = w * 1.25 + 0.8;
    const radius = 8.4 + w * 1.5;
    structures.push({
      id: `wave-ridge-${w}`,
      category: 'fluid_wave_ridge',
      kind: 'fluid_wave_ridge',
      title: `Crête d’Onde Liquide #${w + 1}`,
      name: `Crête d’Onde Liquide #${w + 1}`,
      subtitle: 'Profondeur temporelle cumulée',
      description:
        'Strate océanique en verre fluide sculptée par vos heures de jeu cumulées. Chaque palier horaire approfondit l’horizon.',
      statLabel: 'Temps total de jeu effectif',
      statValueFormatted: `${totalHours} h (Strate ${w + 1})`,
      rarity: w >= 3 ? 'epic' : 'common',
      position: [
        Number((Math.cos(angle) * radius).toFixed(2)),
        Number((-0.6 + w * 0.25).toFixed(2)),
        Number((Math.sin(angle) * radius).toFixed(2)),
      ],
      scale: Number((1.1 + w * 0.18).toFixed(2)),
      rotationSpeed: 0.08,
      orbitRadius: radius,
      orbitAngle: angle,
      elevationY: -0.6 + w * 0.25,
      colorTone: 'secondary',
      unlockedAt: nowIso,
    });
  }

  // 4. Crystal Spires: Representing Achievements Obtained
  const crystalCount = Math.min(
    thresholds.maxCrystalSpires,
    Math.min(6, Math.max(1, Math.floor(params.achievementsUnlockedCount / 2))),
  );
  for (let c = 0; c < crystalCount; c++) {
    const angle = (c / crystalCount) * Math.PI * 2 + 1.1;
    const radius = 3.4 + (c % 2) * 1.3;
    const y = Number((1.1 + (c % 3) * 0.45).toFixed(2));
    structures.push({
      id: `crystal-spire-${c + 1}`,
      category: 'crystal_spire',
      kind: 'crystal_spire',
      title: `Flèche Cristalline #${c + 1}`,
      name: `Flèche Cristalline #${c + 1}`,
      subtitle: 'Réfraction des trophées vérifiés',
      description:
        'Formation cristalline issue des succès officiels remontés par la télémétrie des jeux compatibles.',
      statLabel: 'Succès confirmés',
      statValueFormatted: `${params.achievementsUnlockedCount} succès`,
      rarity: c >= 3 ? 'epic' : 'rare',
      position: [
        Number((Math.cos(angle) * radius).toFixed(2)),
        y,
        Number((Math.sin(angle) * radius).toFixed(2)),
      ],
      scale: Number((0.95 + (c % 2) * 0.22).toFixed(2)),
      rotationSpeed: 0.35,
      orbitRadius: radius,
      orbitAngle: angle,
      elevationY: y,
      colorTone: 'crystal',
      unlockedAt: nowIso,
    });
  }

  // 5. Stargate Portals: Representing Completed Games
  const completedList = reallyPlayedGames.filter((g) => g.isCompleted);
  const portalsCount = Math.min(4, Math.max(params.completedGamesCount, completedList.length));
  for (let p = 0; p < portalsCount; p++) {
    const completedGame = completedList[p];
    const angle = p * (Math.PI / 2) + 0.4;
    const radius = 6.9;
    structures.push({
      id: `portal-${p + 1}`,
      category: 'stargate_portal',
      kind: 'stargate_portal',
      title: completedGame ? `Portail — ${completedGame.title}` : `Portail Stellaire #${p + 1}`,
      name: completedGame ? `Portail — ${completedGame.title}` : `Portail Stellaire #${p + 1}`,
      subtitle: 'Arche ouverte par la complétion d’un jeu',
      description:
        'Portail dimensionnel en verre liquide actif dès qu’un titre est terminé à 100% selon sa télémétrie officielle.',
      statLabel: 'Jeux terminés',
      statValueFormatted: `${params.completedGamesCount} terminé(s)`,
      linkedGameId: completedGame?.gameId ?? null,
      linkedGameSlug: completedGame?.slug ?? null,
      rarity: 'legendary',
      position: [
        Number((Math.cos(angle) * radius).toFixed(2)),
        2.3,
        Number((Math.sin(angle) * radius).toFixed(2)),
      ],
      scale: 1.25,
      rotationSpeed: 0.45,
      orbitRadius: radius,
      orbitAngle: angle,
      elevationY: 2.3,
      colorTone: 'gold',
      unlockedAt: nowIso,
    });
  }

  // 6. Diversity Harmonic Prism if genresExploredCount >= 2
  if (params.genresExploredCount >= 2) {
    structures.push({
      id: 'diversity-prism',
      category: 'geometric_monolith',
      kind: 'geometric_monolith',
      title: 'Prisme Harmonique de Diversité',
      name: 'Prisme Harmonique de Diversité',
      subtitle: `${params.genresExploredCount} genres explorés`,
      description:
        'Prisme de résonance qui se déploie au-dessus du noyau lorsque vous explorez plusieurs genres vidéoludiques distincts.',
      statLabel: 'Variété des genres',
      statValueFormatted: `${params.genresExploredCount} genres`,
      rarity: params.genresExploredCount >= 3 ? 'epic' : 'rare',
      position: [0, 3.6, 0],
      scale: 1.05,
      rotationSpeed: 0.5,
      orbitRadius: 0,
      orbitAngle: 0,
      elevationY: 3.6,
      colorTone: 'emerald',
      unlockedAt: nowIso,
    });
  }

  // 7. Discovered Easter Egg Secret Artifacts
  params.discoveredEasterEggs.forEach((egg, idx) => {
    const angle = idx * 1.45 + 2.1;
    const radius = 4.6 + (idx % 2) * 2.8;
    const y = 2.8 + (idx % 2) * 0.7;
    structures.push({
      id: `secret-${egg.id}`,
      category: 'secret_artifact',
      kind: 'secret_artifact',
      title: `Relique — ${egg.title}`,
      name: `Relique — ${egg.title}`,
      subtitle: 'Artéfact Astral débloqué (Easter Egg)',
      description: `Sculpture secrète apparue dans votre univers suite à la découverte de l’Easter Egg « ${egg.title} ».`,
      statLabel: 'Secret découvert',
      statValueFormatted: egg.title,
      linkedEasterEggId: egg.id,
      rarity: 'secret',
      position: [
        Number((Math.cos(angle) * radius).toFixed(2)),
        Number(y.toFixed(2)),
        Number((Math.sin(angle) * radius).toFixed(2)),
      ],
      scale: 1.15,
      rotationSpeed: 0.65,
      orbitRadius: radius,
      orbitAngle: angle,
      elevationY: y,
      colorTone: 'secret',
      unlockedAt: nowIso,
    });
  });

  const orbitalParticleCount = Math.min(
    thresholds.maxOrbitalParticles,
    Math.max(
      24,
      Math.round(
        (params.totalSessionsCount / Math.max(1, thresholds.sessionsPerParticleCluster)) * 12,
      ),
    ),
  );

  return {
    userId: params.userId,
    seedHash,
    evolutionStage,
    evolutionTitle: stageTitles[evolutionStage] || stageTitles[1],
    worldRadius: Number(
      (14 + Math.min(18, totalHours * 0.45 + reallyPlayedGames.length * 1.5)).toFixed(1),
    ),
    oceanWaveLayers: waveComplexityLayers,
    waveComplexityLayers,
    orbitalParticleCount,
    particleDensity: orbitalParticleCount,
    ambientLightIntensity: Number((1.0 + Math.min(0.6, evolutionStage * 0.08)).toFixed(2)),
    preferredRenderMode:
      params.preferredRenderMode ?? (thresholds.enable3DWebGLByDefault ? '3d' : '2d'),
    cameraAutoRotate: params.cameraAutoRotate ?? true,
    ambientPreset: params.ambientPreset ?? 'liquid_chrome',
    structures,
    generatedAt: nowIso,
    lastUpdatedAt: nowIso,
  };
}

/**
 * Backend helper: checks if a viewer has permission to access a specific visibility domain
 */
export function canViewerAccessDomain(
  privacy: PlayerPrivacySettingsDto,
  domain:
    | 'profileVisibility'
    | 'playTimeVisibility'
    | 'gamesStatsVisibility'
    | 'badgesVisibility'
    | 'easterEggsVisibility'
    | 'universeVisibility'
    | 'activityFeedVisibility',
  relationship: 'self' | 'accepted' | 'pending_incoming' | 'pending_outgoing' | 'blocked' | 'none',
): boolean {
  if (relationship === 'blocked') return false;
  if (relationship === 'self') return true;
  const level = privacy[domain];
  if (level === 'public') return true;
  if (level === 'friends' && relationship === 'accepted') return true;
  return false;
}
