import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { useLauncherStore } from '@/launcher/store';
import { useStudiosStore } from '@/launcher/studios/store';
import { createStudiosSeed } from '@/launcher/studios/seed';
import { DEFAULT_LEVELS, publishedGames } from '@/launcher/studios/model';
import { usePlatformStore, resetPlatformStore, isPlatformModerator } from '@/launcher/platform/store';
import { ANALYTICS_SESSION_TTL_MS, computePublicStats } from '@/launcher/platform/analytics';
import {
  channelLabel,
  computeContentSha256,
  createPublishDraft,
  publishDraftToStore,
  validatePublishDraft,
  validateStep,
} from '@/launcher/platform/publish';
import type { PublishDraft } from '@/launcher/platform/types';
import { compareSemver, isValidSemver, sha256Hex } from '@/launcher/platform/utils';
import {
  DLC_CATEGORIES,
  checkDlcCompatibility,
  dlcTypeLabel,
  emptyDlcInput,
  validateDlcInput,
  type DlcContent,
  type DlcInput,
} from '@/launcher/platform/dlc';
import { PublishWizardPage } from '@/launcher/pages/platform/PublishWizardPage';
import { DlcHubPage } from '@/launcher/pages/platform/DlcHubPage';
import { GameStatsPanel } from '@/launcher/platform/GameStatsPanel';
import { GameDlcSection } from '@/launcher/platform/GameDlcSection';
import { useToastStore } from '@/stores/toastStore';
import type { StudioGame } from '@/launcher/studios/types';
import type { LocalProfile } from '@/launcher/types';

const DEMO: LocalProfile = {
  pseudo: 'demo',
  displayName: 'Démo',
  createdAt: '2026-01-01T00:00:00.000Z',
  role: 'player',
};

const SUPERADMIN: LocalProfile = {
  pseudo: 'superadmin',
  displayName: 'Super administrateur',
  createdAt: '2026-01-01T00:00:00.000Z',
  role: 'super-admin',
};

function resetAll(profile: LocalProfile = DEMO) {
  window.localStorage.clear();
  window.sessionStorage.clear();
  useStudiosStore.setState({
    ...createStudiosSeed(),
    activeStudioId: null,
    levels: structuredClone(DEFAULT_LEVELS),
  });
  resetPlatformStore();
  useLauncherStore.setState({
    ready: true,
    profile,
    accounts: [profile],
    games: [],
    scanGames: [],
    locked: false,
  });
  useToastStore.setState({ toasts: [] });
}

function validDraft(actor = 'demo', patch: Partial<PublishDraft> = {}): PublishDraft {
  return {
    ...createPublishDraft(actor, 'Nova Forge'),
    studioId: 'studio-nova',
    name: 'Nova Drift',
    shortDescription: 'Un jeu d’arcade spatial en coopération',
    description:
      'Nova Drift est un jeu d’arcade spatial coopératif où tu personnalises ton vaisseau.',
    developer: 'Nova Forge',
    genre: 'Action',
    tags: ['arcade', 'coopération'],
    languages: ['Français', 'Anglais'],
    platforms: ['Windows', 'Linux'],
    logoUrl: '/brand/onyx-mark.png',
    coverUrl: 'https://example.com/cover.png',
    iconUrl: 'https://example.com/icon.png',
    videoUrl: '',
    screenshots: [{ id: 'shot-1', label: 'Combat spatial', url: 'https://example.com/shot.png' }],
    channel: 'stable',
    version: '1.0.0',
    changelog: 'Première version jouable\nMode coopération',
    releaseNotes: 'Merci aux testeurs',
    prerequisites: 'Windows 10, 8 Go de RAM',
    supportedPlatforms: ['Windows'],
    files: [
      { name: 'nova-drift.zip', sizeBytes: 1024, format: 'ZIP', sha256: 'a'.repeat(64) },
    ],
    launchArgs: '--windowed',
    launchWorkdir: 'C:\\Jeux\\NovaDrift',
    dependencies: ['DirectX 12'],
    integrityVerified: true,
    confirmPublic: true,
    confirmRights: true,
    ...patch,
  };
}

function makeGame(overrides: Partial<StudioGame> = {}): StudioGame {
  return {
    id: 'g-test',
    studioId: 'studio-nova',
    name: 'Test Game',
    slug: 'test-game',
    tagline: 'Accroche',
    description: 'Description',
    category: 'Action',
    logoInitial: 'TG',
    color: '#1e293b',
    accent: '#6ea8ff',
    bannerStyle: 'minimal',
    screenshots: [],
    version: '1.2.0',
    minSpec: '',
    recSpec: '',
    notes: '',
    status: 'published',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    downloads: 100,
    players: 40,
    activePlayers: 0,
    launches: 80,
    playtimeHours: 0,
    rating: 0,
    ratingCount: 0,
    daily: [],
    versions: [],
    changelogs: [],
    beta: null,
    ...overrides,
  };
}

function aetherGame(): StudioGame {
  const game = useStudiosStore.getState().games.find((item) => item.id === 'game-aether');
  if (!game) throw new Error('Jeu de test introuvable');
  return game;
}

function dlcInput(overrides: Partial<DlcInput> = {}): DlcInput {
  const game = aetherGame();
  return {
    ...emptyDlcInput('game-aether', game.version),
    name: 'Les Terres oubliées',
    description: 'Une nouvelle zone étendue avec des quêtes inédites.',
    category: 'extensions',
    subtype: 'Nouvelle zone',
    customType: '',
    screenshots: ['https://example.com/dlc.png'],
    version: '1.0.0',
    files: [{ name: 'dlc.zip', sizeBytes: 2048, format: 'ZIP', sha256: 'b'.repeat(64) }],
    publishDate: '2026-12-16',
    changelog: 'Ajoute une nouvelle zone.',
    compatibility: { minGameVersion: game.version, maxGameVersion: '' },
    ...overrides,
  };
}

function publishApprovedDlc(overrides: Partial<DlcInput> = {}, actor = 'demo'): DlcContent {
  const saved = usePlatformStore.getState().saveDlc(actor, dlcInput(overrides));
  usePlatformStore.getState().submitDlc(actor, saved.id);
  return usePlatformStore.getState().moderateDlc('superadmin', saved.id, 'approved', '');
}

beforeEach(() => {
  resetAll();
});

/* ------------------------------------------------------------------ */
/* Publication — assistant en 5 étapes                                 */
/* ------------------------------------------------------------------ */

describe('Publication de jeux — assistant et validation administrative', () => {
  it('calcule de vraies empreintes SHA-256 et compare les versions semver', async () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(await computeContentSha256('abc')).toBe(sha256Hex('abc'));
    expect(compareSemver('1.4.0', '1.3.2')).toBe(1);
    expect(compareSemver('1.10.0', '1.9.0')).toBe(1);
    expect(compareSemver('1.0.0-beta.1', '1.0.0')).toBe(-1);
    expect(isValidSemver('1.2.3')).toBe(true);
    expect(isValidSemver('1.2')).toBe(false);
  });

  it('valide chaque étape de l’assistant et signale les champs manquants', () => {
    const empty = createPublishDraft('demo');
    const errors = validatePublishDraft(empty);
    expect(errors[1].length).toBeGreaterThan(0);
    expect(errors[2].length).toBeGreaterThan(0);
    expect(errors[3].length).toBeGreaterThan(0);
    expect(errors[4].length).toBeGreaterThan(0);
    expect(errors[5].length).toBeGreaterThan(0);

    const draft = validDraft();
    for (let step = 1; step <= 5; step += 1) {
      expect(validateStep(draft, step)).toEqual([]);
    }
    expect(validateStep({ ...draft, version: '1.2' }, 3)).toContain(
      'Le numéro de version est invalide. Utilise le format 1.0.0.',
    );
    expect(validateStep({ ...draft, integrityVerified: false }, 4)).toContain(
      'Lance la vérification d’intégrité des fichiers avant de continuer.',
    );
    expect(validateStep({ ...draft, files: [] }, 4).length).toBeGreaterThan(0);
    expect(validateStep({ ...draft, files: [{ name: 'x.zip', sizeBytes: 10, format: 'ZIP', sha256: 'oops' }] }, 4).length).toBeGreaterThan(0);
    expect(validateStep({ ...draft, confirmPublic: false }, 5)).toContain(
      'Confirme que les informations publiées sont exactes.',
    );
  });

  it('publie Alpha, Bêta, stable et accès anticipé via la validation Super Admin', () => {
    for (const channel of ['alpha', 'beta', 'stable', 'early-access'] as const) {
      const draft = validDraft('demo', {
        channel,
        name: `Jeu ${channel}`,
        version: '1.0.0',
      });
      const { game, submission } = publishDraftToStore(draft, 'studio-nova');
      expect(game.status).toBe('in-review');
      expect(submission.status).toBe('pending');
      expect(submission.channel).toBe(channel);
      expect(submission.published).toBeUndefined();
      expect(publishedGames(useStudiosStore.getState().games).some((item) => item.id === game.id)).toBe(false);

      // La validation administrative n’est jamais contournée.
      useStudiosStore.getState().decideSubmission('superadmin', submission.id, 'accepted', 'Conforme');
      const published = useStudiosStore.getState().games.find((item) => item.id === game.id)!;
      expect(published.status).toBe('published');
      expect(published.version).toBe('1.0.0');
      const version = published.versions[published.versions.length - 1];
      expect(version.channel).toBe(channel);
      expect(channelLabel(version.channel)).toBe(channelLabel(channel));
      expect(published.publication?.developer).toBe('Nova Forge');
      expect(published.publication?.tags).toEqual(['arcade', 'coopération']);
      expect(published.publication?.launchArgs).toBe('--windowed');
      expect(published.screenshots[0]?.url).toBe('https://example.com/shot.png');
    }
  });

  it('refuse un envoi par un rôle sans permission ou avec un brouillon incomplet', () => {
    expect(() => publishDraftToStore(validDraft('noah'), 'studio-nova')).toThrow(/rôle/);
    expect(() => publishDraftToStore(validDraft('demo', { files: [] }), 'studio-nova')).toThrow();
    expect(() => publishDraftToStore(validDraft('demo'), 'studio-inconnu')).toThrow(/Studio introuvable/);
    expect(usePlatformStore.getState().dlcs).toEqual([]);
  });

  it('parcourt l’assistant complet et envoie une version Bêta à la validation', async () => {
    render(
      <MemoryRouter>
        <PublishWizardPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Publier un jeu' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/nom du jeu/i);

    fireEvent.change(screen.getByLabelText('Nom du jeu'), { target: { value: 'Nova Drift' } });
    fireEvent.change(screen.getByLabelText('Description courte'), {
      target: { value: 'Un jeu d’arcade spatial en coopération' },
    });
    fireEvent.change(screen.getByLabelText('Description complète'), {
      target: { value: 'Nova Drift est un jeu d’arcade spatial coopératif avec des vaisseaux personnalisables.' },
    });
    fireEvent.change(screen.getByLabelText('Développeur / studio'), {
      target: { value: 'Nova Forge' },
    });
    fireEvent.change(screen.getByLabelText('Tags'), { target: { value: 'arcade, coopération' } });
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));

    fireEvent.change(screen.getByLabelText('URL du logo'), {
      target: { value: '/brand/onyx-mark.png' },
    });
    fireEvent.change(screen.getByLabelText('URL de l’image de couverture'), {
      target: { value: 'https://example.com/cover.png' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Ajouter une capture/ }));
    fireEvent.change(screen.getByLabelText('Libellé de la capture 1'), {
      target: { value: 'Combat spatial' },
    });
    fireEvent.change(screen.getByLabelText('URL de la capture 1'), {
      target: { value: 'https://example.com/shot.png' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));

    fireEvent.click(screen.getByRole('radio', { name: /Bêta/ }));
    fireEvent.change(screen.getByLabelText('Numéro de version'), { target: { value: '1.2.0' } });
    fireEvent.change(screen.getByLabelText('Changelog'), {
      target: { value: 'Nouveau mode coopératif\nÉquilibrage des armes' },
    });
    fireEvent.change(screen.getByLabelText('Notes de mise à jour'), {
      target: { value: 'Merci aux testeurs !' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));

    fireEvent.click(screen.getByRole('button', { name: /Ajouter un fichier/ }));
    fireEvent.change(screen.getByLabelText('Nom du fichier 1'), {
      target: { value: 'nova-drift.zip' },
    });
    fireEvent.change(screen.getByLabelText('Taille en octets 1'), { target: { value: '2048' } });
    fireEvent.change(
      screen.getByLabelText('Contenu texte pour calculer l’empreinte du fichier 1'),
      { target: { value: 'contenu du build' } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Calculer le SHA-256 du fichier 1' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Empreinte SHA-256 1')).toHaveValue(sha256Hex('contenu du build')),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Vérifier l’intégrité' }));
    expect(screen.getByTestId('integrity-status')).toHaveTextContent(/Intégrité vérifiée/);
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));

    expect(screen.getByText('5. Vérification et publication')).toBeInTheDocument();
    expect(screen.getByText('v1.2.0 · Bêta')).toBeInTheDocument();
    fireEvent.click(
      screen.getByLabelText(/Je confirme que ces informations seront publiques et exactes/),
    );
    fireEvent.click(
      screen.getByLabelText(/Je confirme détenir les droits sur les fichiers et contenus publiés/),
    );
    fireEvent.click(screen.getByRole('button', { name: /Envoyer à la validation/ }));

    expect(await screen.findByTestId('publish-success')).toHaveTextContent(/Demande de publication envoyée/);
    expect(screen.getByTestId('publish-success')).toHaveTextContent(/Bêta/);

    const game = useStudiosStore.getState().games.find((item) => item.name === 'Nova Drift');
    expect(game).toBeDefined();
    expect(game?.status).toBe('in-review');
    expect(game?.publication?.launchArgs).toBeUndefined();
    const submission = useStudiosStore
      .getState()
      .submissions.find((item) => item.gameId === game?.id);
    expect(submission?.channel).toBe('beta');
    expect(submission?.version).toBe('1.2.0');
    expect(submission?.status).toBe('pending');
  });

  it('conserve le brouillon de publication entre deux ouvertures', () => {
    const first = render(
      <MemoryRouter>
        <PublishWizardPage />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText('Nom du jeu'), {
      target: { value: 'Brouillon persistant' },
    });
    first.unmount();
    render(
      <MemoryRouter>
        <PublishWizardPage />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText('Nom du jeu')).toHaveValue('Brouillon persistant');
  });
});

/* ------------------------------------------------------------------ */
/* Statistiques publiques                                              */
/* ------------------------------------------------------------------ */

describe('Statistiques publiques — événements distincts et confidentialité', () => {
  it('distingue téléchargements, téléchargements réussis, installations, lancements et sessions actives', () => {
    const now = Date.parse('2026-12-16T12:00:00.000Z');
    const yesterday = '2026-12-15';
    const game = makeGame({
      daily: [{ date: yesterday, downloads: 5, players: 2, launches: 4 }],
      versions: [
        {
          version: '1.2.0',
          notes: 'Équilibrage',
          createdAt: '2026-12-01T00:00:00.000Z',
          submittedBy: 'demo',
          status: 'published',
          files: [],
          channel: 'beta',
        },
        {
          version: '1.0.0',
          notes: 'Sortie',
          createdAt: '2026-11-01T00:00:00.000Z',
          submittedBy: 'demo',
          status: 'superseded',
          files: [],
        },
      ],
    });

    const baseline = computePublicStats(game, [], now);
    expect(baseline.totalDownloads).toBe(100);
    expect(baseline.recentDownloads).toBe(5);
    expect(baseline.onlinePlayers).toBe(0);
    expect(baseline.owners).toBe(40);
    expect(baseline.launchers).toBe(40);
    expect(baseline.versions.map((version) => version.channel)).toEqual(['beta', 'stable']);

    const store = usePlatformStore.getState();
    const downloadId = store.recordDownloadStarted('g-test', { at: now });
    expect(usePlatformStore.getState().recordDownloadStarted('g-test', { at: now + 1, downloadId })).toBe(downloadId);
    let stats = computePublicStats(game, usePlatformStore.getState().events, now + 5);
    expect(stats.downloadStarted).toBe(1);
    expect(stats.totalDownloads).toBe(100);
    expect(stats.downloadCompleted).toBe(0);

    expect(usePlatformStore.getState().recordDownloadCompleted('g-test', downloadId, { at: now })).toBe(true);
    expect(usePlatformStore.getState().recordDownloadCompleted('g-test', downloadId, { at: now })).toBe(false);
    stats = computePublicStats(game, usePlatformStore.getState().events, now + 5);
    expect(stats.totalDownloads).toBe(101);
    expect(stats.downloadCompleted).toBe(1);
    expect(stats.recentDownloads).toBe(6);

    expect(
      usePlatformStore.getState().recordInstall('g-test', { version: '1.2.0', actorRef: 'anon_a', at: now }),
    ).toBe(true);
    expect(
      usePlatformStore.getState().recordInstall('g-test', { version: '1.2.0', actorRef: 'anon_a', at: now }),
    ).toBe(false);
    expect(
      usePlatformStore.getState().recordInstall('g-test', { version: '1.2.0', actorRef: 'anon_b', at: now }),
    ).toBe(true);
    expect(
      usePlatformStore.getState().recordLaunch('g-test', { actorRef: 'anon_a', at: now, eventId: 'evt-1' }),
    ).toBe(true);
    expect(
      usePlatformStore.getState().recordLaunch('g-test', { actorRef: 'anon_a', at: now, eventId: 'evt-1' }),
    ).toBe(false);
    stats = computePublicStats(game, usePlatformStore.getState().events, now + 5);
    expect(stats.installs).toBe(2);
    expect(stats.owners).toBe(42);
    expect(stats.launches).toBe(81);
    expect(stats.launchers).toBe(41);

    // Sessions : TTL 2 minutes, fin explicite et expiration.
    expect(usePlatformStore.getState().heartbeatGameSession('g-test', 's1', now)).toBe(true);
    expect(usePlatformStore.getState().heartbeatGameSession('g-test', 's1', now)).toBe(false);
    usePlatformStore.getState().heartbeatGameSession('g-test', 's2', now - ANALYTICS_SESSION_TTL_MS - 1);
    stats = computePublicStats(game, usePlatformStore.getState().events, now + 1000);
    expect(stats.onlinePlayers).toBe(1);
    stats = computePublicStats(game, usePlatformStore.getState().events, now + ANALYTICS_SESSION_TTL_MS + 1);
    expect(stats.onlinePlayers).toBe(0);

    usePlatformStore.getState().endGameSession('g-test', 's1', now + 500);
    usePlatformStore.getState().heartbeatGameSession('g-test', 's3', now);
    expect(computePublicStats(game, usePlatformStore.getState().events, now + 1000).onlinePlayers).toBe(1);
    usePlatformStore.getState().endGameSession('g-test', 's3', now + 2000);
    expect(computePublicStats(game, usePlatformStore.getState().events, now + 3000).onlinePlayers).toBe(0);

    // Aucune donnée personnelle dans la projection publique.
    const serialized = JSON.stringify(stats);
    expect(serialized).not.toContain('anon_a');
    expect(serialized).not.toContain('anon_b');
    expect(serialized).not.toContain('s1');
    expect(serialized).not.toContain('demo');
    expect(serialized).not.toContain('@');
  });

  it('affiche les statistiques publiques avec graphique et historique des versions', () => {
    const versionToday = new Date().toISOString().slice(0, 10);
    const game = makeGame({
      daily: [{ date: versionToday, downloads: 3, players: 1, launches: 2 }],
      versions: [
        {
          version: '1.2.0',
          notes: 'Équilibrage',
          createdAt: '2026-12-01T00:00:00.000Z',
          submittedBy: 'demo',
          status: 'published',
          files: [],
          channel: 'beta',
        },
      ],
    });
    render(<GameStatsPanel game={game} />);
    const panel = screen.getByTestId('public-stats');
    const kpiValue = (label: string) => {
      const element = within(panel).getByText(label);
      return element.parentElement?.parentElement?.querySelector('p')?.textContent ?? null;
    };
    expect(within(panel).getByText('Statistiques publiques')).toBeInTheDocument();
    expect(kpiValue('Téléchargements réussis')).toBe('100');
    expect(kpiValue('Téléchargements récents')).toBe('3');
    expect(kpiValue('Joueurs en ligne')).toBe('1');
    expect(kpiValue('Utilisateurs possédant le jeu')).toBe('40');
    expect(within(panel).getByRole('img')).toHaveAccessibleName(/Graphique des téléchargements/);
    expect(within(panel).getByText(/Téléchargement \(intention\)/)).toBeInTheDocument();
    expect(within(panel).getByText('Bêta')).toBeInTheDocument();
    expect(within(panel).getByText(/actualisation locale limitée/i)).toBeInTheDocument();
  });
});

/* ------------------------------------------------------------------ */
/* DLC et contenus additionnels                                        */
/* ------------------------------------------------------------------ */

describe('DLC — création, catégories, publication et modération', () => {
  it('crée un brouillon, exige la validation admin et gère refus, corrections et suspension', () => {
    const game = aetherGame();
    const store = usePlatformStore.getState();
    expect(() => store.saveDlc('maya', dlcInput())).toThrow(/rôle/);
    expect(() => usePlatformStore.getState().saveDlc('demo', dlcInput({ name: 'X' }))).toThrow(/nom/);
    expect(() => usePlatformStore.getState().saveDlc('demo', dlcInput({ files: [] }))).not.toThrow();

    const draft = usePlatformStore.getState().saveDlc('demo', dlcInput({ files: [] }));
    expect(draft.status).toBe('draft');
    expect(() => usePlatformStore.getState().submitDlc('demo', draft.id)).toThrow(/fichier/);
    expect(() => usePlatformStore.getState().installDlc('demo', draft.id, game.version)).toThrow(/pas approuvé/);

    // Enregistrement avec fichier puis soumission.
    usePlatformStore.getState().saveDlc('demo', dlcInput(), draft.id);
    const submitted = usePlatformStore.getState().submitDlc('demo', draft.id);
    expect(submitted.status).toBe('pending');
    expect(submitted.submittedBy).toBe('demo');
    expect(() => usePlatformStore.getState().moderateDlc('demo', draft.id, 'approved')).toThrow(/administrateurs/);
    expect(() => usePlatformStore.getState().moderateDlc('superadmin', draft.id, 'rejected', '')).toThrow(/motif/);
    const rejected = usePlatformStore.getState().moderateDlc('superadmin', draft.id, 'rejected', 'Description insuffisante');
    expect(rejected.status).toBe('rejected');
    expect(rejected.decisionReason).toBe('Description insuffisante');
    expect(() => usePlatformStore.getState().installDlc('demo', draft.id, game.version)).toThrow(/pas approuvé/);

    // Corrections puis nouvelle soumission.
    usePlatformStore.getState().saveDlc(
      'demo',
      dlcInput({ description: 'Une nouvelle zone étendue avec des quêtes inédites et des boss.' }),
      draft.id,
    );
    usePlatformStore.getState().submitDlc('demo', draft.id);
    const changes = usePlatformStore.getState().moderateDlc('superadmin', draft.id, 'changes-requested', 'Ajoute des captures.');
    expect(changes.status).toBe('changes-requested');
    usePlatformStore.getState().submitDlc('demo', draft.id);
    const approved = usePlatformStore.getState().moderateDlc('superadmin', draft.id, 'approved', '');
    expect(approved.status).toBe('approved');
    expect(approved.decidedBy).toBe('superadmin');
    expect(() => usePlatformStore.getState().moderateDlc('superadmin', draft.id, 'approved', '')).toThrow();

    const installation = usePlatformStore.getState().installDlc('demo', draft.id, game.version);
    expect(installation.version).toBe('1.0.0');
    expect(usePlatformStore.getState().installations).toHaveLength(1);

    // Suspension : le contenu n’est plus distribuable mais reste installé avec avertissement.
    const suspended = usePlatformStore.getState().moderateDlc('superadmin', draft.id, 'suspend', 'Contenu problématique');
    expect(suspended.status).toBe('suspended');
    expect(usePlatformStore.getState().installations).toHaveLength(1);
    const compatibility = checkDlcCompatibility({
      game,
      dlc: suspended,
      allDlcs: usePlatformStore.getState().dlcs,
      installedDlcIds: [draft.id],
      mode: 'installed',
    });
    expect(compatibility.ok).toBe(true);
    expect(compatibility.issues.some((issue) => issue.code === 'not-approved' && !issue.blocking)).toBe(true);
    expect(() => usePlatformStore.getState().installDlc('luna', draft.id, game.version)).toThrow(/pas approuvé/);
    const reactivated = usePlatformStore.getState().moderateDlc('superadmin', draft.id, 'reactivate', '');
    expect(reactivated.status).toBe('approved');

    usePlatformStore.getState().uninstallDlc('demo', draft.id);
    expect(usePlatformStore.getState().installations).toHaveLength(0);
    expect(isPlatformModerator('superadmin')).toBe(true);
    expect(isPlatformModerator('demo')).toBe(false);
  });

  it('couvre les quatre catégories et accepte un type personnalisé', () => {
    expect(DLC_CATEGORIES.map((category) => category.id)).toEqual([
      'characters',
      'extensions',
      'packs',
      'other',
    ]);
    const characters = usePlatformStore.getState().saveDlc(
      'demo',
      dlcInput({ name: 'Armure Onyx', category: 'characters', subtype: 'Skin / apparence' }),
    );
    expect(dlcTypeLabel(characters)).toBe('Personnages · Skin / apparence');
    const packs = usePlatformStore.getState().saveDlc(
      'demo',
      dlcInput({ name: 'Pack ressources', category: 'packs', subtype: 'Pack de ressources' }),
    );
    expect(dlcTypeLabel(packs)).toContain('Packs');
    const custom = usePlatformStore.getState().saveDlc(
      'demo',
      dlcInput({
        name: 'Making-of interactif',
        category: 'other',
        subtype: '',
        customType: 'Documentaire interactif',
        version: '0.9.0',
      }),
    );
    expect(dlcTypeLabel(custom)).toBe('Autres · Documentaire interactif');
    expect(() =>
      usePlatformStore.getState().saveDlc(
        'demo',
        dlcInput({ name: 'Sans type', category: 'other', subtype: '', customType: '' }),
      ),
    ).toThrow(/sous-type|type personnalisé/);
  });

  it('vérifie dépendances, incompatibilités, cycles, compatibilité et indépendance des versions', () => {
    const game = aetherGame();
    expect(game.version).toBe('1.3.2');
    const base = publishApprovedDlc({
      name: 'Base',
      compatibility: { minGameVersion: '1.3.2', maxGameVersion: '1.3.2' },
    });
    const addon = publishApprovedDlc({
      name: 'Addon',
      prerequisites: { requiredDlcIds: [base.id], technical: ['DirectX 12'] },
      compatibility: { minGameVersion: '1.3.2', maxGameVersion: '1.3.2' },
    });
    expect(() => usePlatformStore.getState().installDlc('demo', addon.id, '1.3.2')).toThrow(/Base|requis/);
    usePlatformStore.getState().installDlc('demo', base.id, '1.3.2');
    usePlatformStore.getState().installDlc('demo', addon.id, '1.3.2');
    expect(usePlatformStore.getState().installations).toHaveLength(2);
    expect(() => usePlatformStore.getState().installDlc('demo', addon.id, '1.3.2')).toThrow(/déjà installé/);
    expect(() => usePlatformStore.getState().installDlc('luna', addon.id, '1.0.0')).toThrow(/trop ancienne/);

    // Incompatibilité déclarée avec un DLC déjà installé.
    const rival = publishApprovedDlc({
      name: 'Rival',
      incompatibilities: [base.id],
      compatibility: { minGameVersion: '1.3.2', maxGameVersion: '1.3.2' },
    });
    expect(() => usePlatformStore.getState().installDlc('demo', rival.id, '1.3.2')).toThrow(/Incompatible avec « Base/);

    // Boucle de dépendances refusée.
    expect(() =>
      usePlatformStore.getState().saveDlc(
        'demo',
        dlcInput({
          name: 'Base',
          prerequisites: { requiredDlcIds: [addon.id], technical: [] },
          compatibility: { minGameVersion: '1.3.2', maxGameVersion: '1.3.2' },
        }),
        base.id,
      ),
    ).toThrow(/boucle/);
    const loopInput = dlcInput({
      name: 'Auto',
      prerequisites: { requiredDlcIds: ['dlc-x'], technical: [] },
    });
    expect(
      validateDlcInput(
        loopInput,
        [
          {
            ...base,
            id: 'dlc-x',
            prerequisites: { requiredDlcIds: ['dlc-y'], technical: [] },
          },
          { ...base, id: 'dlc-y', prerequisites: { requiredDlcIds: ['dlc-x'], technical: [] } },
        ],
        { currentId: 'dlc-x' },
      ).some((error) => error.includes('boucle') || error.includes('lui-même')),
    ).toBe(true);

    // Le parent passe en 1.4.0 : le DLC reste installé mais signale l’incompatibilité.
    useStudiosStore.getState().decideSubmission('superadmin', 'sub-aether-140', 'accepted', 'Conforme');
    const updatedGame = aetherGame();
    expect(updatedGame.version).toBe('1.4.0');
    expect(usePlatformStore.getState().installations.find((item) => item.dlcId === base.id)?.version).toBe('1.0.0');
    const baseNow = usePlatformStore.getState().dlcs.find((item) => item.id === base.id)!;
    const installedIds = usePlatformStore.getState().installations.map((item) => item.dlcId);
    const warning = checkDlcCompatibility({
      game: updatedGame,
      dlc: baseNow,
      allDlcs: usePlatformStore.getState().dlcs,
      installedDlcIds: installedIds,
      mode: 'installed',
    });
    expect(warning.ok).toBe(true);
    expect(warning.issues.some((issue) => issue.code === 'parent-version-too-new' && !issue.blocking)).toBe(true);
    const strict = checkDlcCompatibility({
      game: updatedGame,
      dlc: baseNow,
      allDlcs: usePlatformStore.getState().dlcs,
      installedDlcIds: installedIds,
      mode: 'install',
    });
    expect(strict.ok).toBe(false);

    // Nouvelle installation limitée à 1.3.2 bloquée sur le parent 1.4.0.
    const oldOnly = publishApprovedDlc({
      name: 'Ancien',
      compatibility: { minGameVersion: '1.3.2', maxGameVersion: '1.3.2' },
    });
    expect(() => usePlatformStore.getState().installDlc('luna', oldOnly.id, '1.4.0')).toThrow(/plus récente/);

    // Mise à jour du DLC : repasse en validation puis rétablit la compatibilité.
    const pendingUpdate = usePlatformStore.getState().saveDlc(
      'demo',
      dlcInput({
        name: 'Base',
        version: '1.1.0',
        changelog: 'Compatible avec la version 1.4.0 du jeu.',
        compatibility: { minGameVersion: '1.4.0', maxGameVersion: '' },
      }),
      base.id,
    );
    expect(pendingUpdate.status).toBe('pending');
    expect(() => usePlatformStore.getState().updateDlcInstallation('demo', base.id, '1.4.0')).toThrow(/validation|approuvé|distribuable/);
    usePlatformStore.getState().moderateDlc('superadmin', base.id, 'approved', '');
    const updatedInstallation = usePlatformStore.getState().updateDlcInstallation('demo', base.id, '1.4.0');
    expect(updatedInstallation.version).toBe('1.1.0');
    expect(() => usePlatformStore.getState().updateDlcInstallation('demo', base.id, '1.4.0')).toThrow(/déjà à jour/);

    usePlatformStore.getState().uninstallDlc('demo', addon.id);
    usePlatformStore.getState().uninstallDlc('demo', base.id);
    expect(usePlatformStore.getState().installations).toHaveLength(0);
  });
});

describe('DLC — interface publique, gestion et modération', () => {
  it('affiche les DLC approuvés, masque les brouillons et gère installer/désinstaller', () => {
    const game = aetherGame();
    const approved = publishApprovedDlc({ name: 'Les Terres oubliées' });
    usePlatformStore.getState().saveDlc('demo', dlcInput({ name: 'Brouillon secret', version: '0.1.0' }));
    render(
      <MemoryRouter>
        <GameDlcSection game={game} />
      </MemoryRouter>,
    );
    const section = screen.getByTestId('game-dlc-section');
    expect(within(section).getByText('Les Terres oubliées')).toBeInTheDocument();
    expect(within(section).getByText(/Extensions · Nouvelle zone/)).toBeInTheDocument();
    expect(within(section).getByText('Approuvé')).toBeInTheDocument();
    expect(within(section).queryByText('Brouillon secret')).not.toBeInTheDocument();

    fireEvent.click(within(section).getByRole('button', { name: 'Installer' }));
    expect(within(section).getByText('Installé · v1.0.0')).toBeInTheDocument();
    expect(within(section).getByRole('button', { name: 'Désinstaller' })).toBeInTheDocument();

    fireEvent.click(within(section).getByRole('button', { name: 'Désinstaller' }));
    expect(within(section).queryByText('Installé · v1.0.0')).not.toBeInTheDocument();
    expect(usePlatformStore.getState().installations).toHaveLength(0);
    expect(approved.status).toBe('approved');
  });

  it('bloque l’installation d’un DLC incompatible avec la version du jeu', () => {
    const game = aetherGame();
    publishApprovedDlc({
      name: 'Trop récent',
      compatibility: { minGameVersion: '9.0.0', maxGameVersion: '' },
    });
    render(
      <MemoryRouter>
        <GameDlcSection game={game} />
      </MemoryRouter>,
    );
    const section = screen.getByTestId('game-dlc-section');
    expect(within(section).getByText(/trop ancienne/)).toBeInTheDocument();
    expect(within(section).getByRole('button', { name: 'Installer' })).toBeDisabled();
  });

  it('crée, soumet et modère un DLC depuis l’espace de gestion', async () => {
    render(
      <MemoryRouter>
        <DlcHubPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Contenus additionnels' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Nouveau DLC/ }));
    fireEvent.change(screen.getByLabelText('Nom du DLC'), { target: { value: 'Odyssée glacée' } });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Une extension glacée avec de nouveaux niveaux inédits.' },
    });
    fireEvent.change(screen.getByLabelText('Changelog'), {
      target: { value: 'Ajoute trois niveaux inédits.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Ajouter un fichier/ }));
    fireEvent.change(screen.getByLabelText('Nom du fichier DLC 1'), {
      target: { value: 'odyssee-glacee.zip' },
    });
    fireEvent.change(screen.getByLabelText('Taille en octets DLC 1'), { target: { value: '4096' } });
    fireEvent.change(screen.getByLabelText('SHA-256 DLC 1'), { target: { value: 'c'.repeat(64) } });
    fireEvent.click(screen.getByRole('button', { name: /Soumettre à validation/ }));
    expect(
      await screen.findByText(/a été soumis à la validation administrative/),
    ).toBeInTheDocument();
    const created = usePlatformStore.getState().dlcs.find((dlc) => dlc.name === 'Odyssée glacée');
    expect(created?.status).toBe('pending');
    expect(created?.files[0]?.sha256).toBe('c'.repeat(64));
    expect(usePlatformStore.getState().dlcs.find((dlc) => dlc.name === 'Odyssée glacée')?.category).toBe('extensions');

    // Côté administration : approbation, puis suspension avec motif.
    act(() => {
      useLauncherStore.setState({ profile: SUPERADMIN, accounts: [SUPERADMIN] });
    });
    fireEvent.click(screen.getByRole('tab', { name: /Administration/ }));
    expect(await screen.findByText('Validation des contenus additionnels')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Approuver/ }));
    expect(await screen.findByText(/« Odyssée glacée » : approuvé/)).toBeInTheDocument();
    expect(usePlatformStore.getState().dlcs.find((dlc) => dlc.name === 'Odyssée glacée')?.status).toBe('approved');

    fireEvent.change(screen.getByLabelText('Motif de modération pour Odyssée glacée'), {
      target: { value: 'Contenu instable' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Suspendre/ }));
    expect(await screen.findByText(/« Odyssée glacée » : suspendu/)).toBeInTheDocument();
    expect(usePlatformStore.getState().dlcs.find((dlc) => dlc.name === 'Odyssée glacée')?.status).toBe('suspended');

    fireEvent.click(screen.getByRole('tab', { name: /Catalogue/ }));
    expect(screen.queryByText('Odyssée glacée')).not.toBeInTheDocument();
    expect(screen.getByText(/Aucun contenu additionnel approuvé/)).toBeInTheDocument();
  });
});
