import { beforeEach, describe, expect, it } from 'vitest';
import { useStudiosStore } from '@/launcher/studios/store';
import { createStudiosSeed } from '@/launcher/studios/seed';
import { DEFAULT_LEVELS, publishedGames } from '@/launcher/studios/model';
import type { GameFile, RecruitmentOffer } from '@/launcher/studios/types';

const build: GameFile = {
  name: 'build.zip',
  sizeBytes: 10_000,
  format: 'ZIP',
  sha256: 'a'.repeat(64),
};

function resetStudios() {
  useStudiosStore.setState({
    ...createStudiosSeed(),
    activeStudioId: null,
    levels: structuredClone(DEFAULT_LEVELS),
  });
}

beforeEach(() => {
  window.localStorage.clear();
  resetStudios();
});

describe('Studios de jeux', () => {
  it('refuse une soumission à un rôle sans la permission', () => {
    expect(() =>
      useStudiosStore.getState().submitGame({
        studioId: 'studio-nova',
        gameId: 'game-deep',
        actor: 'max',
        version: '2.2.0',
        notes: 'Test',
        features: [],
        fixes: [],
        technical: [],
        files: [build],
      }),
    ).toThrow(/Ton rôle ne permet pas/);
  });

  it('réserve les décisions de publication au Super Admin', () => {
    expect(() =>
      useStudiosStore
        .getState()
        .decideSubmission('demo', 'sub-aether-140', 'accepted', ''),
    ).toThrow(/Super Admin/);
    expect(useStudiosStore.getState().submissions.find((item) => item.id === 'sub-aether-140')?.status).toBe(
      'pending',
    );
  });

  it('publie une mise à jour acceptée et conserve l’ancienne version', () => {
    useStudiosStore.getState().decideSubmission('superadmin', 'sub-aether-140', 'accepted', 'Conforme');

    const game = useStudiosStore.getState().games.find((item) => item.id === 'game-aether');
    expect(game?.status).toBe('published');
    expect(game?.version).toBe('1.4.0');
    expect(game?.versions.find((version) => version.version === '1.3.2')?.status).toBe('superseded');
    expect(game?.versions.find((version) => version.version === '1.4.0')?.status).toBe('published');
    expect(useStudiosStore.getState().submissions.find((item) => item.id === 'sub-aether-140')?.status).toBe(
      'accepted',
    );
    expect(useStudiosStore.getState().decisions[0].decision).toBe('accepted');
    expect(publishedGames([game!])).toHaveLength(1);
    expect(useStudiosStore.getState().studios.find((item) => item.id === 'studio-nova')?.xp).toBe(5000);
  });

  it('exige un motif pour un refus et ne publie pas la première soumission', () => {
    expect(() =>
      useStudiosStore.getState().decideSubmission('superadmin', 'sub-kite-080', 'rejected', ''),
    ).toThrow(/motif/);

    useStudiosStore.getState().decideSubmission('superadmin', 'sub-kite-080', 'rejected', 'Build incomplet');
    const game = useStudiosStore.getState().games.find((item) => item.id === 'game-kite');
    expect(game?.status).toBe('rejected');
    expect(useStudiosStore.getState().notifications[0].title).toBe('Demande refusée');
  });

  it('recrute une candidature acceptée et ferme la dernière place', () => {
    useStudiosStore.getState().decideApplication('demo', 'app-nova-ari', 'accepted', 'Bienvenue');

    const studio = useStudiosStore.getState().studios.find((item) => item.id === 'studio-nova');
    const member = studio?.members.find((item) => item.pseudo === 'ari');
    const offer = useStudiosStore.getState().offers.find((item) => item.id === 'offer-nova-qa');
    expect(member?.role).toBe('tester');
    expect(offer?.places).toBe(0);
    expect(offer?.status).toBe('closed');
  });

  it('garde l’identifiant et le studio d’une offre immuables et refuse les places négatives', () => {
    useStudiosStore.getState().updateOffer('demo', 'offer-nova-qa', {
      studioId: 'studio-pixel',
      id: 'offer-detournee',
    } as Partial<RecruitmentOffer>);
    const offer = useStudiosStore.getState().offers.find((item) => item.id === 'offer-nova-qa');
    expect(offer?.studioId).toBe('studio-nova');
    expect(offer?.id).toBe('offer-nova-qa');
    expect(() =>
      useStudiosStore.getState().updateOffer('demo', 'offer-nova-qa', { places: -5 }),
    ).toThrow(/positif/);
  });

  it('refuse une offre de fondateur et une deuxième acceptation sans place', () => {
    expect(() =>
      useStudiosStore.getState().publishOffer('demo', 'studio-nova', {
        title: 'Nouveau fondateur',
        role: 'founder',
        places: 1,
        description: 'Test',
        skills: [],
        responsibilities: [],
        collaboration: 'remote',
        conditions: '',
      }),
    ).toThrow(/fondateur/);

    useStudiosStore.getState().applyToOffer('newbie', 'Newbie', 'offer-nova-qa', ['QA'], 'Je veux tester.');
    const second = useStudiosStore.getState().applications.find((item) => item.pseudo === 'newbie');
    useStudiosStore.getState().decideApplication('demo', 'app-nova-ari', 'accepted', 'Bienvenue');
    expect(() =>
      useStudiosStore.getState().decideApplication('demo', second!.id, 'accepted', 'Bienvenue'),
    ).toThrow(/plus de place/);
    expect(() =>
      useStudiosStore.getState().decideApplication('demo', 'app-nova-ari', 'rejected', 'Trop tard'),
    ).toThrow(/déjà/);
  });

  it('empêche de changer la version publiée hors soumission et refuse une régression', () => {
    useStudiosStore.getState().updateGame('demo', 'game-aether', { version: '9.9.9' } as never);
    expect(useStudiosStore.getState().games.find((item) => item.id === 'game-aether')?.version).toBe('1.3.2');
    expect(() =>
      useStudiosStore.getState().submitGame({
        studioId: 'studio-nova',
        gameId: 'game-deep',
        actor: 'demo',
        version: '1.0.0',
        notes: 'Retour arrière',
        features: [],
        fixes: [],
        technical: [],
        files: [build],
      }),
    ).toThrow(/supérieure/);
  });

  it('refuse une publication si le studio est suspendu', () => {
    useStudiosStore.getState().suspendStudio('superadmin', 'studio-nova', 'Contrôle');
    expect(() =>
      useStudiosStore.getState().decideSubmission('superadmin', 'sub-aether-140', 'accepted', 'Conforme'),
    ).toThrow(/suspendu/);
    expect(useStudiosStore.getState().submissions.find((item) => item.id === 'sub-aether-140')?.status).toBe(
      'pending',
    );
  });

  it('isole les actions de gestion et permet au Super Admin de suspendre puis réactiver', () => {
    expect(() =>
      useStudiosStore.getState().removeMember('max', 'studio-nova', 'noah'),
    ).toThrow(/Ton rôle ne permet pas/);

    useStudiosStore.getState().suspendStudio('superadmin', 'studio-nova', 'Contrôle qualité');
    expect(useStudiosStore.getState().studios.find((item) => item.id === 'studio-nova')?.status).toBe(
      'suspended',
    );
    expect(
      useStudiosStore.getState().games.filter((game) => game.studioId === 'studio-nova' && game.status === 'published'),
    ).toHaveLength(0);

    useStudiosStore.getState().reactivateStudio('superadmin', 'studio-nova');
    expect(
      useStudiosStore.getState().games.filter((game) => game.studioId === 'studio-nova' && game.status === 'published'),
    ).toHaveLength(2);
  });
});
