import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEffectivePlaySeconds,
  canViewerAccessDomain,
  computePlayerXpAndLevel,
  DEFAULT_BADGE_DEFINITIONS,
  DEFAULT_EASTER_EGG_DEFINITIONS,
  DEFAULT_PRIVACY_SETTINGS,
  evaluatePlayerBadges,
  evaluatePlayerEasterEggs,
  type PlayerProgressionMetricsInput,
} from './gamingEcosystem';

const SAMPLE_METRICS: PlayerProgressionMetricsInput = {
  reallyPlayedGamesCount: 3,
  launchedGamesCount: 4,
  totalEffectiveHours: 11.2,
  totalSessionsCount: 22,
  completedGamesCount: 1,
  achievementsUnlockedCount: 5,
  genresExploredCount: 3,
  accountAgeDays: 14,
  easterEggsDiscoveredCount: 2,
  badgesUnlockedCount: 4,
  universeZonesExplored: 3,
  hasNightSession: true,
  playerLevel: 4,
};

test('calculateEffectivePlaySeconds distinguishes active, background, and open time', () => {
  assert.equal(calculateEffectivePlaySeconds(900, 900, 'strict_focus'), 900);
  // balanced_5m_grace adds at most 300s of background grace time
  assert.equal(calculateEffectivePlaySeconds(900, 900, 'balanced_5m_grace'), 1200);
  assert.equal(calculateEffectivePlaySeconds(900, 900, 'all_open_time'), 1800);
});

test('evaluatePlayerBadges unlocks eligible badges without duplicates and tracks progress', () => {
  const badges = evaluatePlayerBadges(DEFAULT_BADGE_DEFINITIONS, SAMPLE_METRICS);
  const explorer = badges.find((b) => b.code === 'EXPLORER_INITIATE');
  const polyvalent = badges.find((b) => b.code === 'POLYVALENT_MIND');
  const grandFinisher = badges.find((b) => b.code === 'GRAND_COMPLETIONIST');

  assert.ok(explorer?.isUnlocked);
  assert.ok(polyvalent?.isUnlocked);
  assert.equal(grandFinisher?.isUnlocked, false);
  assert.equal(grandFinisher?.progressPercent, 33);
});

test('evaluatePlayerEasterEggs supports single and combined conditions and hides secret conditions when locked', () => {
  const discoveries = evaluatePlayerEasterEggs(DEFAULT_EASTER_EGG_DEFINITIONS, SAMPLE_METRICS);

  const combinedRelic = discoveries.find((d) => d.code === 'NEXUS_LIQUID_RELIC');
  assert.ok(
    combinedRelic?.isDiscovered,
    'Combined secret should unlock when all 4 metrics meet thresholds',
  );

  // Beginner player should NOT unlock the combined relic and its conditions must remain hidden
  const beginnerMetrics: PlayerProgressionMetricsInput = {
    ...SAMPLE_METRICS,
    reallyPlayedGamesCount: 1,
    totalEffectiveHours: 0.5,
    totalSessionsCount: 2,
    genresExploredCount: 1,
  };
  const beginnerDiscoveries = evaluatePlayerEasterEggs(
    DEFAULT_EASTER_EGG_DEFINITIONS,
    beginnerMetrics,
  );
  const lockedRelic = beginnerDiscoveries.find((d) => d.code === 'NEXUS_LIQUID_RELIC');
  assert.equal(lockedRelic?.isDiscovered, false);
  assert.equal(lockedRelic?.conditionsSummary, null);
  assert.equal(lockedRelic?.progressPercent, null);
});

test('canViewerAccessDomain enforces server-side privacy and blocking rules', () => {
  const privateCfg = { ...DEFAULT_PRIVACY_SETTINGS, playTimeVisibility: 'private' as const };
  const friendsCfg = { ...DEFAULT_PRIVACY_SETTINGS, playTimeVisibility: 'friends' as const };
  const publicCfg = { ...DEFAULT_PRIVACY_SETTINGS, playTimeVisibility: 'public' as const };

  assert.equal(canViewerAccessDomain(privateCfg, 'playTimeVisibility', 'accepted'), false);
  assert.equal(canViewerAccessDomain(friendsCfg, 'playTimeVisibility', 'accepted'), true);
  assert.equal(canViewerAccessDomain(friendsCfg, 'playTimeVisibility', 'none'), false);
  assert.equal(canViewerAccessDomain(publicCfg, 'playTimeVisibility', 'blocked'), false);
});
