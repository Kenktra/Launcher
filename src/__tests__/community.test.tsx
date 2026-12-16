import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '@/App';
import { useLauncherStore } from '@/launcher/store';
import type { LocalGame, LocalProfile } from '@/launcher/types';
import {
  COMMUNITY_STORAGE_KEY,
  localCommunityBackend,
  resetLocalCommunityStorage,
} from '@/launcher/community/localBackend';
import { useCommunityStore } from '@/launcher/community/store';
import type {
  CommunityLoadContext,
  CommunitySnapshot,
  DeviceGameStats,
  LocalAccountRef,
} from '@/launcher/community/types';
import { compareLibraries } from '@/launcher/community/compare';
import { buildCatalog } from '@/launcher/catalog/lookup';
import {
  computeCropRect,
  AVATAR_SHAPE_STORAGE_KEY,
  useAvatarShapeStore,
} from '@/launcher/community/ui';
import {
  MAX_AVATAR_BYTES,
  validateImageDataUrl,
  validateSocials,
  validateUsername,
} from '@/launcher/community/validation';
import { BACKGROUND_PAGE_KEYS } from '@/launcher/backgrounds/catalog';
import { PublicProfilePage } from '@/launcher/pages/community/ProfilePages';
import { FriendsPage } from '@/launcher/pages/community/FriendsPage';

const OLD_DATE = '2024-01-01T00:00:00.000Z';
const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const TINY_PNG_2 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

const buffyAccount: LocalProfile = {
  pseudo: 'Buffy',
  displayName: 'Buffy',
  createdAt: OLD_DATE,
  role: 'player',
};
const alexAccount: LocalProfile = {
  pseudo: 'Alex',
  displayName: 'Alex',
  createdAt: OLD_DATE,
  role: 'player',
};
const adminAccount: LocalProfile = {
  pseudo: 'Admin',
  displayName: 'Admin',
  createdAt: OLD_DATE,
  role: 'super-admin',
};
const ACCOUNTS: LocalProfile[] = [buffyAccount, alexAccount, adminAccount];
const ACCOUNT_REFS: LocalAccountRef[] = ACCOUNTS;

function makeGame(id: string, title: string, overrides: Partial<LocalGame> = {}): LocalGame {
  return {
    id,
    title,
    platform: 'windows',
    deviceId: 'test-device',
    favorite: false,
    addedAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    playtimeSeconds: 0,
    metadata: { path: `C:/Games/${title}.exe` },
    ...overrides,
  };
}

const GAMES: LocalGame[] = [
  makeGame('game-1', 'Test Game', { playtimeSeconds: 36_000, lastLaunchedAt: '2026-12-10T10:00:00.000Z' }),
  makeGame('game-2', 'Second Game', { playtimeSeconds: 7_200, lastLaunchedAt: '2026-12-08T10:00:00.000Z' }),
  makeGame('game-3', 'Third Game', { playtimeSeconds: 1_800 }),
  makeGame('game-4', 'Fourth Game'),
  makeGame('game-5', 'Fifth Game'),
];
const DEVICE_GAMES: DeviceGameStats[] = GAMES.map((game) => ({
  id: game.id,
  playtimeSeconds: game.playtimeSeconds,
  lastLaunchedAt: game.lastLaunchedAt ?? null,
}));

function context(actor: string, extraGames: DeviceGameStats[] = []): CommunityLoadContext {
  return {
    actor,
    accounts: ACCOUNT_REFS,
    deviceGames: [...DEVICE_GAMES, ...extraGames],
  };
}

function badgeIds(snapshot: CommunitySnapshot, profileId: string): string[] {
  if (profileId === snapshot.me.id) return snapshot.me.badges.map((award) => award.badgeId);
  const profile = snapshot.profiles.find((item) => item.id === profileId);
  return (profile?.badges ?? []).map((award) => award.badgeId);
}

function seedLauncher(profile: LocalProfile = buffyAccount, games: LocalGame[] = GAMES): void {
  useLauncherStore.setState({
    ready: true,
    loading: false,
    profile,
    accounts: ACCOUNTS,
    locked: false,
    games,
    scanGames: [],
    scanProgress: null,
    scanSummary: null,
    scanning: false,
    error: null,
  });
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.location.hash = '';
  resetLocalCommunityStorage();
  useCommunityStore.getState().reset();
  useAvatarShapeStore.setState({ shape: 'circle' });
  seedLauncher();
});

describe('validation du profil et recadrage', () => {
  it('impose un pseudo unique valide et normalisé', () => {
    expect(validateUsername('  Alex.Dev  ')).toBeNull();
    expect(validateUsername('a')).toMatch(/2 à 24/);
    expect(validateUsername('pseudo avec espaces')).not.toBeNull();
    expect(validateUsername('échec')).not.toBeNull();
  });

  it('valide les images de profil (format et taille)', () => {
    expect(validateImageDataUrl(TINY_PNG, 'avatar')).toBeNull();
    expect(validateImageDataUrl('data:image/gif;base64,AAAA', 'avatar')).not.toBeNull();
    expect(validateImageDataUrl('data:text/plain;base64,AAAA', 'avatar')).not.toBeNull();
    const huge = `data:image/png;base64,${'A'.repeat(Math.ceil(((MAX_AVATAR_BYTES + 2048) * 4) / 3))}`;
    expect(validateImageDataUrl(huge, 'avatar')).toMatch(/trop lourde/);
    expect(validateImageDataUrl(huge, 'banner')).toBeNull();
  });

  it('valide les liens sociaux (http/https uniquement, 4 maximum)', () => {
    expect(validateSocials([{ id: '1', label: 'Discord', url: 'https://discord.gg/test' }])).toBeNull();
    expect(validateSocials([{ id: '1', label: 'Piège', url: 'javascript:alert(1)' }])).not.toBeNull();
    expect(
      validateSocials(
        Array.from({ length: 5 }, (_, index) => ({
          id: String(index),
          label: `Lien ${index}`,
          url: 'https://example.com',
        })),
      ),
    ).toMatch(/4 liens/);
  });

  it('calcule un recadrage « cover » centré, zoomable et borné', () => {
    const base = computeCropRect({
      imageWidth: 1000,
      imageHeight: 500,
      targetWidth: 512,
      targetHeight: 512,
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
    });
    expect(base.scale).toBeCloseTo(1.024);
    expect(base.drawWidth).toBeCloseTo(1024);
    expect(base.drawHeight).toBeCloseTo(512);
    expect(base.dx).toBeCloseTo(-256);
    expect(base.dy).toBeCloseTo(0);

    const zoomed = computeCropRect({
      imageWidth: 1000,
      imageHeight: 500,
      targetWidth: 512,
      targetHeight: 512,
      zoom: 2,
      offsetX: 1,
      offsetY: 5,
    });
    expect(zoomed.dx).toBeCloseTo(0);
    // Déplacement vertical borné : l'image zoomée couvre toute la hauteur.
    expect(zoomed.dy).toBeCloseTo(0);
    const clamped = computeCropRect({
      imageWidth: 500,
      imageHeight: 500,
      targetWidth: 512,
      targetHeight: 512,
      zoom: 99,
      offsetX: -9,
      offsetY: 9,
    });
    expect(clamped.scale).toBeCloseTo(1.024 * 3);
    expect(clamped.dx).toBeCloseTo(-512 * 2);
    expect(clamped.dy).toBeCloseTo(0);
  });

  it('mémorise la forme d’affichage de l’avatar', () => {
    expect(useAvatarShapeStore.getState().shape).toBe('circle');
    useAvatarShapeStore.getState().setShape('rounded');
    expect(window.localStorage.getItem(AVATAR_SHAPE_STORAGE_KEY)).toBe('rounded');
    expect(useAvatarShapeStore.getState().shape).toBe('rounded');
    useAvatarShapeStore.getState().setShape('circle');
  });
});

describe('moteur communautaire local (mêmes règles que le backend Rust)', () => {
  it('crée un profil stable par compte local et initialise la bibliothèque', () => {
    const snapshot = localCommunityBackend.load(context('Buffy'));
    expect(snapshot.me.username).toBe('buffy');
    expect(snapshot.me.displayName).toBe('Buffy');
    expect(snapshot.me.id).toMatch(/^profil-/);
    expect(snapshot.me.libraryGameIds).toEqual(['game-1', 'game-2', 'game-3', 'game-4', 'game-5']);
    expect(snapshot.me.privacy).toEqual({
      library: 'public',
      activity: 'friends',
      badges: 'public',
      playtime: 'public',
      friends: 'public',
    });
    expect(snapshot.profiles.map((profile) => profile.username).sort()).toEqual([
      'admin',
      'alex',
    ]);
    const buffyBadges = badgeIds(snapshot, snapshot.me.id);
    expect(buffyBadges).toEqual(
      expect.arrayContaining([
        'anciennete-30j',
        'anciennete-365j',
        'premier-jeu',
        'premiere-partie',
        'heures-10',
      ]),
    );
    expect(buffyBadges).not.toContain('heures-100');
    expect(buffyBadges).not.toContain('collection-10');
    expect(buffyBadges).not.toContain('favoris-5');
    expect(buffyBadges).not.toContain('profil-complet');
    expect(buffyBadges).not.toContain('premier-ami');

    // Les données restent stockées sous la clé versionnée, avec le lien stable au compte.
    const stored = JSON.parse(window.localStorage.getItem(COMMUNITY_STORAGE_KEY) ?? '{}') as {
      profiles?: { accountPseudo: string; username: string }[];
    };
    expect(stored.profiles?.some((profile) => profile.accountPseudo === 'Buffy')).toBe(true);
  });

  it('garantit l’unicité du pseudo unique (insensible à la casse) et sépare pseudo affiché', () => {
    const first = localCommunityBackend.load(context('Buffy'));
    const alexId = first.profiles.find((profile) => profile.username === 'alex')?.id;
    expect(alexId).toBeTruthy();

    expect(() => localCommunityBackend.updateProfile('Alex', { username: 'BUFFY' })).toThrow(
      /déjà utilisé/i,
    );
    expect(() => localCommunityBackend.updateProfile('Alex', { username: 'x' })).toThrow(/2 à 24/);
    expect(() => localCommunityBackend.updateProfile('Alex', { displayName: '   ' })).toThrow(
      /ne peut pas être vide/i,
    );

    localCommunityBackend.updateProfile('Alex', { username: 'Alex.Dev', displayName: 'Alexandre' });
    const buffyView = localCommunityBackend.load(context('Buffy'));
    const alexInBuffy = buffyView.profiles.find((profile) => profile.id === alexId);
    expect(alexInBuffy?.id).toBe(alexId);
    expect(alexInBuffy?.username).toBe('alex.dev');
    expect(alexInBuffy?.displayName).toBe('Alexandre');

    // Deux profils peuvent partager le même pseudo d'affichage.
    localCommunityBackend.updateProfile('Buffy', { displayName: 'Alexandre' });
    const shared = localCommunityBackend.load(context('Buffy'));
    expect(shared.me.displayName).toBe('Alexandre');
    expect(shared.profiles.find((profile) => profile.id === alexId)?.displayName).toBe('Alexandre');
    // Le pseudo unique, lui, n'a pas changé.
    expect(shared.me.username).toBe('buffy');
  });

  it('conserve l’identité interne et les amitiés quand le pseudo unique change', () => {
    const initial = localCommunityBackend.load(context('Buffy'));
    const buffyId = initial.me.id;
    const alexId = initial.profiles.find((profile) => profile.username === 'alex')!.id;
    localCommunityBackend.friendRequest('Buffy', alexId);
    localCommunityBackend.friendRespond('Alex', buffyId, true);

    localCommunityBackend.updateProfile('Buffy', { username: 'buffy-renamed' });
    localCommunityBackend.updateProfile('Alex', { username: 'alex-renamed' });
    const buffyView = localCommunityBackend.load(context('Buffy'));
    const alexView = localCommunityBackend.load(context('Alex'));
    expect(buffyView.me.id).toBe(buffyId);
    expect(buffyView.me.username).toBe('buffy-renamed');
    expect(alexView.me.id).toBe(alexId);
    expect(alexView.me.username).toBe('alex-renamed');
    expect(alexView.profiles.find((profile) => profile.id === buffyId)?.friendship).toBe('friends');
    expect(buffyView.profiles.find((profile) => profile.id === alexId)?.friendship).toBe('friends');
    expect(badgeIds(alexView, alexId)).toContain('premier-ami');
  });

  it('ajoute, modifie et supprime avatar et bannière, puis attribue « Profil soigné »', () => {
    localCommunityBackend.load(context('Buffy'));
    expect(() =>
      localCommunityBackend.updateProfile('Buffy', { avatarUrl: 'data:text/html;base64,AAAA' }),
    ).toThrow(/Format d’image refusé/);
    expect(() => localCommunityBackend.updateProfile('Buffy', { accent: 'rouge' })).toThrow(
      /Couleur d’accent invalide/,
    );

    localCommunityBackend.updateProfile('Buffy', { avatarUrl: TINY_PNG });
    let snapshot = localCommunityBackend.load(context('Buffy'));
    expect(snapshot.me.avatarUrl).toBe(TINY_PNG);
    expect(badgeIds(snapshot, snapshot.me.id)).not.toContain('profil-complet');

    localCommunityBackend.updateProfile('Buffy', { avatarUrl: TINY_PNG_2 });
    localCommunityBackend.updateProfile('Buffy', { bannerUrl: TINY_PNG });
    localCommunityBackend.updateProfile('Buffy', { bio: 'Joueur de jeux indépendants.' });
    snapshot = localCommunityBackend.load(context('Buffy'));
    expect(snapshot.me.avatarUrl).toBe(TINY_PNG_2);
    expect(snapshot.me.bannerUrl).toBe(TINY_PNG);
    expect(badgeIds(snapshot, snapshot.me.id)).toContain('profil-complet');
    // Le badge « Profil soigné » est visible par les autres (badges publics par défaut).
    const alexView = localCommunityBackend.load(context('Alex'));
    expect(badgeIds(alexView, snapshot.me.id)).toContain('profil-complet');

    localCommunityBackend.updateProfile('Buffy', { avatarUrl: '', bannerUrl: '' });
    snapshot = localCommunityBackend.load(context('Buffy'));
    expect(snapshot.me.avatarUrl).toBeNull();
    expect(snapshot.me.bannerUrl).toBeNull();
    // Un badge automatique déjà obtenu reste acquis.
    expect(badgeIds(snapshot, snapshot.me.id)).toContain('profil-complet');
  });

  it('attribue et retire les badges manuels uniquement via un super administrateur', () => {
    const snapshot = localCommunityBackend.load(context('Buffy'));
    const buffyId = snapshot.me.id;

    expect(() => localCommunityBackend.awardBadge('Buffy', buffyId, 'fondateur', '')).toThrow(
      /administrateur autorisé/i,
    );
    expect(() => localCommunityBackend.awardBadge('Admin', buffyId, 'premier-jeu', '')).toThrow(
      /attribué manuellement/i,
    );
    expect(() =>
      localCommunityBackend.awardBadge('Admin', buffyId, 'fondateur', 'x'.repeat(201)),
    ).toThrow(/200/);

    localCommunityBackend.awardBadge('Admin', buffyId, 'fondateur', 'Membre historique');
    let buffyView = localCommunityBackend.load(context('Buffy'));
    const founder = buffyView.me.badges.find((award) => award.badgeId === 'fondateur');
    expect(founder?.awardedBy).toBe('admin');
    expect(founder?.note).toBe('Membre historique');
    expect(founder?.hidden).toBe(false);
    expect(
      buffyView.activity.some((event) => event.kind === 'badge_earned' && event.targetId === 'fondateur'),
    ).toBe(true);
    expect(() => localCommunityBackend.awardBadge('Admin', buffyId, 'fondateur', '')).toThrow(
      /déjà attribué/i,
    );

    // Les autres voient le badge manuel, sauf s'il est masqué.
    let alexView = localCommunityBackend.load(context('Alex'));
    expect(badgeIds(alexView, buffyId)).toContain('fondateur');

    expect(() => localCommunityBackend.setFeaturedBadges('Buffy', ['inconnu'])).toThrow();
    localCommunityBackend.setFeaturedBadges('Buffy', ['fondateur', 'premier-jeu']);
    buffyView = localCommunityBackend.load(context('Buffy'));
    expect(buffyView.me.featuredBadgeIds).toEqual(['fondateur', 'premier-jeu']);

    localCommunityBackend.setBadgeHidden('Buffy', 'fondateur', true);
    buffyView = localCommunityBackend.load(context('Buffy'));
    expect(buffyView.me.featuredBadgeIds).toEqual(['premier-jeu']);
    expect(buffyView.me.badges.find((award) => award.badgeId === 'fondateur')?.hidden).toBe(true);
    alexView = localCommunityBackend.load(context('Alex'));
    expect(badgeIds(alexView, buffyId)).not.toContain('fondateur');

    expect(() => localCommunityBackend.revokeBadge('Alex', buffyId, 'fondateur')).toThrow(
      /administrateur autorisé/i,
    );
    expect(() => localCommunityBackend.revokeBadge('Admin', buffyId, 'premier-jeu')).toThrow(
      /attribués manuellement/i,
    );
    localCommunityBackend.revokeBadge('Admin', buffyId, 'fondateur');
    alexView = localCommunityBackend.load(context('Alex'));
    expect(badgeIds(alexView, buffyId)).not.toContain('fondateur');

  });

  it('refuse plus de 6 badges mis en avant et les badges non obtenus', () => {
    localCommunityBackend.load(context('Buffy'));
    expect(() =>
      localCommunityBackend.setFeaturedBadges('Buffy', [
        'premier-jeu',
        'anciennete-30j',
        'anciennete-365j',
        'premiere-partie',
        'heures-10',
        'premier-ami',
        'collection-10',
      ]),
    ).toThrow(/6 badges/);
    expect(() => localCommunityBackend.setFeaturedBadges('Buffy', ['inconnu'])).toThrow(
      /badges obtenus et visibles/i,
    );
  });

  it('respecte la confidentialité : bibliothèque, temps de jeu, badges, amis, activité, statut', () => {
    const initial = localCommunityBackend.load(context('Buffy'));
    const buffyId = initial.me.id;
    localCommunityBackend.updateProfile('Buffy', {
      privacy: {
        library: 'private',
        playtime: 'private',
        badges: 'private',
        friends: 'private',
        activity: 'private',
      },
      hideStatus: true,
    });
    localCommunityBackend.setLibrary('Buffy', [...initial.me.libraryGameIds, 'secret-game']);
    localCommunityBackend.updateProfile('Buffy', {
      username: 'buffy-secret',
      displayName: 'Buffy Secrète',
    });

    const alexView = localCommunityBackend.load(context('Alex'));
    const buffyInAlex = alexView.profiles.find((profile) => profile.id === buffyId)!;
    expect(buffyInAlex.libraryGameIds).toBeNull();
    expect(buffyInAlex.favoriteGameIds).toBeNull();
    expect(buffyInAlex.badges).toBeNull();
    expect(buffyInAlex.online).toBeNull();
    expect(buffyInAlex.stats).toEqual({
      libraryCount: null,
      favoriteCount: null,
      totalPlaytimeSeconds: null,
      launchedGames: null,
      friendsCount: null,
      level: null,
      xp: null,
      accountAgeDays: buffyInAlex.stats.accountAgeDays,
    });
    expect(buffyInAlex.stats.accountAgeDays).toBeGreaterThan(30);
    const serialized = JSON.stringify(buffyInAlex);
    expect(serialized).not.toContain('game-1');
    expect(serialized).not.toContain('secret-game');
    // Aucun événement d'activité de Buffy dans le flux d'Alex (activité privée).
    expect(alexView.activity.some((event) => event.profileId === buffyId)).toBe(false);
    // Le propriétaire voit toujours tout sur son propre profil.
    const ownView = localCommunityBackend.load(context('Buffy'));
    expect(ownView.me.libraryGameIds).toContain('secret-game');
    expect(ownView.me.online).toBe(true);
  });

  it('ouvre les données « amis uniquement » après acceptation d’une demande d’ami', () => {
    const initial = localCommunityBackend.load(context('Buffy'));
    const buffyId = initial.me.id;
    const alexId = initial.profiles.find((profile) => profile.username === 'alex')!.id;
    localCommunityBackend.updateProfile('Buffy', {
      privacy: { library: 'friends', activity: 'friends', playtime: 'friends' },
    });
    localCommunityBackend.updateProfile('Alex', { privacy: { library: 'friends' } });
    localCommunityBackend.setLibrary('Alex', ['game-1', 'game-2', 'alex-only-game']);
    localCommunityBackend.setLibrary('Buffy', [...initial.me.libraryGameIds, 'buffy-only-game']);

    let alexView = localCommunityBackend.load(context('Alex'));
    let buffyInAlex = alexView.profiles.find((profile) => profile.id === buffyId)!;
    expect(buffyInAlex.libraryGameIds).toBeNull();
    expect(buffyInAlex.stats.totalPlaytimeSeconds).toBeNull();
    expect(JSON.stringify(buffyInAlex)).not.toContain('buffy-only-game');

    localCommunityBackend.friendRequest('Alex', buffyId);
    let buffyView = localCommunityBackend.load(context('Buffy'));
    expect(buffyView.profiles.find((profile) => profile.id === alexId)?.friendship).toBe('incoming');
    localCommunityBackend.friendRespond('Buffy', alexId, true);

    alexView = localCommunityBackend.load(context('Alex'));
    buffyInAlex = alexView.profiles.find((profile) => profile.id === buffyId)!;
    expect(buffyInAlex.friendship).toBe('friends');
    expect(buffyInAlex.libraryGameIds).toEqual(
      expect.arrayContaining(['game-1', 'buffy-only-game']),
    );
    expect(buffyInAlex.stats.libraryCount).toBeGreaterThan(0);
    expect(buffyInAlex.stats.totalPlaytimeSeconds).not.toBeNull();
    buffyView = localCommunityBackend.load(context('Buffy'));
    expect(buffyView.profiles.find((profile) => profile.id === alexId)?.libraryGameIds).toEqual([
      'game-1',
      'game-2',
      'alex-only-game',
    ]);

    // Activité « amis uniquement » : visible par l'ami, jamais par un inconnu.
    const third = localCommunityBackend.load(context('Admin'));
    expect(third.activity.some((event) => event.profileId === buffyId)).toBe(false);
    expect(alexView.activity.some((event) => event.profileId === buffyId)).toBe(true);

    // Repasser en privé masque immédiatement, même pour un ami.
    localCommunityBackend.updateProfile('Buffy', { privacy: { library: 'private' } });
    alexView = localCommunityBackend.load(context('Alex'));
    expect(alexView.profiles.find((profile) => profile.id === buffyId)?.libraryGameIds).toBeNull();
  });

  it('ne divulgue jamais les jeux d’une bibliothèque masquée ni les badges masqués ou révoqués dans l’activité', () => {
    const initial = localCommunityBackend.load(context('Buffy'));
    const buffyId = initial.me.id;
    const alexId = initial.profiles.find((profile) => profile.username === 'alex')!.id;

    // Activité publique mais bibliothèque privée : aucun ajout de jeu ne doit filtrer.
    localCommunityBackend.updateProfile('Buffy', {
      privacy: { library: 'private', activity: 'public' },
    });
    localCommunityBackend.setLibrary('Buffy', [...initial.me.libraryGameIds, 'secret-game']);
    let alexView = localCommunityBackend.load(context('Alex'));
    let buffyEvents = alexView.activity.filter((event) => event.profileId === buffyId);
    expect(buffyEvents.some((event) => event.kind === 'profile_created')).toBe(true);
    expect(buffyEvents.some((event) => event.kind === 'game_added')).toBe(false);
    expect(JSON.stringify(alexView.activity)).not.toContain('secret-game');

    // Badge masqué : son événement disparaît de l'activité du propriétaire comme des autres.
    expect(
      buffyEvents.some((event) => event.kind === 'badge_earned' && event.targetId === 'premier-jeu'),
    ).toBe(true);
    localCommunityBackend.setBadgeHidden('Buffy', 'premier-jeu', true);
    alexView = localCommunityBackend.load(context('Alex'));
    expect(
      alexView.activity.some(
        (event) =>
          event.profileId === buffyId && event.kind === 'badge_earned' && event.targetId === 'premier-jeu',
      ),
    ).toBe(false);
    expect(
      alexView.activity.some(
        (event) =>
          event.profileId === buffyId &&
          event.kind === 'badge_earned' &&
          event.targetId === 'premiere-partie',
      ),
    ).toBe(true);
    const buffyOwnHidden = localCommunityBackend.load(context('Buffy'));
    expect(
      buffyOwnHidden.activity.some(
        (event) => event.kind === 'badge_earned' && event.targetId === 'premier-jeu',
      ),
    ).toBe(false);

    // Badges privés : plus aucun événement de badge pour les autres.
    localCommunityBackend.updateProfile('Buffy', { privacy: { badges: 'private' } });
    alexView = localCommunityBackend.load(context('Alex'));
    expect(
      alexView.activity
        .filter((event) => event.profileId === buffyId)
        .some((event) => event.kind === 'badge_earned'),
    ).toBe(false);

    // Bibliothèque « amis uniquement » : les ajouts de jeux restent masqués aux inconnus.
    localCommunityBackend.updateProfile('Buffy', {
      privacy: { badges: 'public', library: 'friends' },
    });
    alexView = localCommunityBackend.load(context('Alex'));
    buffyEvents = alexView.activity.filter((event) => event.profileId === buffyId);
    expect(buffyEvents.some((event) => event.kind === 'game_added')).toBe(false);

    // Après acceptation de l'amitié, les ajouts de jeux redeviennent visibles pour Alex.
    localCommunityBackend.friendRequest('Alex', buffyId);
    localCommunityBackend.friendRespond('Buffy', alexId, true);
    alexView = localCommunityBackend.load(context('Alex'));
    expect(
      alexView.activity.some(
        (event) =>
          event.profileId === buffyId && event.kind === 'game_added' && event.targetId === 'secret-game',
      ),
    ).toBe(true);

    // Badge manuel attribué puis révoqué : l'événement disparaît pour tous, y compris le propriétaire.
    localCommunityBackend.load(context('Admin'));
    localCommunityBackend.awardBadge('Admin', buffyId, 'fondateur', 'Distinction de test');
    alexView = localCommunityBackend.load(context('Alex'));
    expect(
      alexView.activity.some(
        (event) =>
          event.profileId === buffyId && event.kind === 'badge_earned' && event.targetId === 'fondateur',
      ),
    ).toBe(true);
    localCommunityBackend.revokeBadge('Admin', buffyId, 'fondateur');
    for (const actor of ['Alex', 'Buffy']) {
      const view = localCommunityBackend.load(context(actor));
      expect(
        view.activity.some(
          (event) =>
            event.profileId === buffyId &&
            event.kind === 'badge_earned' &&
            event.targetId === 'fondateur',
        ),
      ).toBe(false);
    }
  });

  it('gère les demandes d’amis, l’annulation, le refus et la suppression', () => {
    const initial = localCommunityBackend.load(context('Buffy'));
    const buffyId = initial.me.id;
    const alexId = initial.profiles.find((profile) => profile.username === 'alex')!.id;

    expect(() => localCommunityBackend.friendRequest('Buffy', buffyId)).toThrow(/toi-même/);
    localCommunityBackend.friendRequest('Buffy', alexId);
    expect(() => localCommunityBackend.friendRequest('Buffy', alexId)).toThrow(/déjà en attente/);
    expect(() => localCommunityBackend.friendRequest('Alex', buffyId)).toThrow(/déjà envoyé/);
    let alexView = localCommunityBackend.load(context('Alex'));
    expect(alexView.profiles.find((profile) => profile.id === buffyId)?.friendship).toBe('incoming');
    localCommunityBackend.friendRespond('Alex', buffyId, false);
    expect(
      localCommunityBackend.load(context('Buffy')).profiles.find((profile) => profile.id === alexId)
        ?.friendship,
    ).toBe('none');

    localCommunityBackend.friendRequest('Buffy', alexId);
    localCommunityBackend.friendCancel('Buffy', alexId);
    expect(() => localCommunityBackend.friendCancel('Buffy', alexId)).toThrow(/Aucune demande/);
    expect(() => localCommunityBackend.friendRemove('Buffy', alexId)).toThrow(/pas dans tes amis/);

    localCommunityBackend.friendRequest('Buffy', alexId);
    localCommunityBackend.friendRespond('Alex', buffyId, true);
    const after = localCommunityBackend.load(context('Alex'));
    expect(after.me.stats.friendsCount).toBe(1);
    expect(after.profiles.find((profile) => profile.id === buffyId)?.friendship).toBe('friends');
    localCommunityBackend.friendRemove('Alex', buffyId);
    const removed = localCommunityBackend.load(context('Alex'));
    expect(removed.me.stats.friendsCount).toBe(0);
    expect(removed.profiles.find((profile) => profile.id === buffyId)?.friendship).toBe('none');
  });

  it('nettoie et plafonne la bibliothèque et les favoris (max 12)', () => {
    localCommunityBackend.load(context('Buffy'));
    localCommunityBackend.setLibrary('Buffy', [' game-a ', 'game-a', '', 'game-b']);
    let snapshot = localCommunityBackend.load(context('Buffy'));
    expect(snapshot.me.libraryGameIds).toEqual(['game-a', 'game-b']);
    localCommunityBackend.setFavorites('Buffy', ['game-b', 'game-z']);
    snapshot = localCommunityBackend.load(context('Buffy'));
    expect(snapshot.me.favoriteGameIds).toEqual(['game-b']);

    const many = Array.from({ length: 14 }, (_, index) => `fav-${index}`);
    localCommunityBackend.setLibrary('Buffy', many);
    expect(() => localCommunityBackend.setFavorites('Buffy', many)).toThrow(/12 jeux favoris/);
    localCommunityBackend.setFavorites('Buffy', many.slice(0, 12));
    localCommunityBackend.setLibrary('Buffy', ['fav-0']);
    snapshot = localCommunityBackend.load(context('Buffy'));
    expect(snapshot.me.favoriteGameIds).toEqual(['fav-0']);
    expect(snapshot.me.stats.favoriteCount).toBe(1);
  });

  it('synchronise les nouveaux jeux de l’appareil dans le profil actif via le store', async () => {
    seedLauncher();
    await useCommunityStore.getState().load();
    expect(useCommunityStore.getState().snapshot?.me.libraryGameIds).not.toContain('game-new');

    const newGame = makeGame('game-new', 'Nouveau Jeu');
    seedLauncher(buffyAccount, [...GAMES, newGame]);
    await act(async () => {
      await useCommunityStore.getState().load();
    });
    expect(useCommunityStore.getState().snapshot?.me.libraryGameIds).toContain('game-new');
    expect(
      useCommunityStore.getState().snapshot?.activity.some(
        (event) => event.kind === 'game_added' && event.targetId === 'game-new',
      ),
    ).toBe(true);
  });
});

describe('comparaison des bibliothèques par identifiants', () => {
  it('sépare jeux en commun, uniques et bibliothèque masquée', () => {
    expect(compareLibraries(['a', 'b', 'c'], ['b', 'c', 'd'])).toEqual({
      visible: true,
      common: ['b', 'c'],
      mineOnly: ['a'],
      theirsOnly: ['d'],
    });
    expect(compareLibraries(['a'], null)).toEqual({ visible: false });
    // Même titre, identifiants différents : jamais considérés comme communs.
    const catalog = buildCatalog(
      [makeGame('id-1', 'Même Nom'), makeGame('id-2', 'Même Nom')],
      { games: [], studios: [] },
    );
    expect(catalog.map((entry) => entry.id)).toEqual(['id-1', 'id-2']);
    const comparison = compareLibraries(['id-1'], ['id-2']);
    expect(comparison.visible && comparison.common).toEqual([]);
  });

  it('affiche les jeux en commun, les différences et respecte la confidentialité', async () => {
    const initial = localCommunityBackend.load(context('Buffy'));
    const alexId = initial.profiles.find((profile) => profile.username === 'alex')!.id;
    localCommunityBackend.setLibrary('Alex', ['game-1', 'game-2', 'alex-solo']);
    localCommunityBackend.setLibrary('Buffy', ['game-1', 'game-3', 'buffy-solo']);
    localCommunityBackend.updateProfile('Alex', { privacy: { library: 'public' } });
    const snapshot = localCommunityBackend.load(context('Buffy'));

    // Le catalogue local contient aussi le jeu « alex-solo » pour afficher sa fiche.
    seedLauncher(buffyAccount, [
      makeGame('game-1', 'Test Game'),
      makeGame('game-3', 'Third Game'),
      makeGame('buffy-solo', 'Buffy Solo'),
      makeGame('alex-solo', 'Alex Solo'),
    ]);
    useCommunityStore.setState({
      actor: 'Buffy',
      snapshot,
      loaded: true,
      loading: false,
      error: null,
    });

    const view = render(
      <MemoryRouter initialEntries={['/profile/alex?tab=common']}>
        <Routes>
          <Route path="/profile/:username" element={<PublicProfilePage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: /Comparer les bibliothèques/i })).toBeInTheDocument();
    const commonStatLabel = screen
      .getAllByText('Jeux en commun')
      .find((element) => element.tagName === 'SPAN');
    expect(commonStatLabel?.closest('.rounded-xl')).toHaveTextContent(/1 jeu\(x\)/);
    expect(screen.getByText('Test Game')).toBeInTheDocument();
    expect(screen.queryByText('Third Game')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Uniquement chez moi/i }));
    expect(await screen.findByText('Buffy Solo')).toBeInTheDocument();
    expect(screen.getByText('Third Game')).toBeInTheDocument();
    expect(screen.queryByText('Test Game')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Uniquement chez Alex/i }));
    expect(await screen.findByText('Alex Solo')).toBeInTheDocument();
    expect(screen.queryByText('Buffy Solo')).not.toBeInTheDocument();

    // Fiche accessible depuis la comparaison.
    expect(screen.getByRole('link', { name: /Alex Solo/i })).toHaveAttribute(
      'href',
      '/catalog/alex-solo',
    );
    view.unmount();

    // Bibliothèque privée : aucun jeu, aucun favori, aucun compteur révélé.
    localCommunityBackend.updateProfile('Alex', { privacy: { library: 'private' } });
    const privateSnapshot = localCommunityBackend.load(context('Buffy'));
    const alexPrivate = privateSnapshot.profiles.find((profile) => profile.id === alexId)!;
    expect(alexPrivate.libraryGameIds).toBeNull();
    expect(alexPrivate.favoriteGameIds).toBeNull();
    expect(alexPrivate.stats.libraryCount).toBeNull();
    expect(JSON.stringify(privateSnapshot)).not.toContain('alex-solo');
    useCommunityStore.setState({ snapshot: privateSnapshot, loaded: true });
    render(
      <MemoryRouter initialEntries={['/profile/alex?tab=common']}>
        <Routes>
          <Route path="/profile/:username" element={<PublicProfilePage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText(/Cette bibliothèque est privée/i)).toBeInTheDocument();
    expect(screen.queryByText('Alex Solo')).not.toBeInTheDocument();
  });
});

describe('interface communautaire', () => {
  it('recherche un utilisateur, envoie une demande d’ami et accepte côté autre compte', async () => {
    window.location.hash = '#/community';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Communauté' })).toBeInTheDocument();
    await waitFor(() => expect(useCommunityStore.getState().snapshot).not.toBeNull());

    fireEvent.change(screen.getByLabelText('Rechercher un joueur'), { target: { value: 'alex' } });
    expect((await screen.findAllByText('@alex')).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /^Ajouter$/ }));
    await waitFor(() => {
      const alex = useCommunityStore
        .getState()
        .snapshot?.profiles.find((profile) => profile.username === 'alex');
      expect(alex?.friendship).toBe('outgoing');
    });

    const snapshot = useCommunityStore.getState().snapshot!;
    const buffyId = snapshot.me.id;
    const alexId = snapshot.profiles.find((profile) => profile.username === 'alex')!.id;
    act(() => {
      localCommunityBackend.friendRespond('Alex', buffyId, true);
    });
    await act(async () => {
      await useCommunityStore.getState().load();
    });
    expect(
      useCommunityStore.getState().snapshot?.profiles.find((profile) => profile.id === alexId)
        ?.friendship,
    ).toBe('friends');
  });

  it('paginer les listes quand il y a beaucoup de joueurs', async () => {
    const manyAccounts: LocalProfile[] = [
      buffyAccount,
      ...Array.from({ length: 12 }, (_, index) => ({
        pseudo: `joueur${index + 1}`,
        displayName: `Joueur ${String(index + 1).padStart(2, '0')}`,
        createdAt: OLD_DATE,
        role: 'player' as const,
      })),
    ];
    const snapshot = localCommunityBackend.load({
      actor: 'Buffy',
      accounts: manyAccounts,
      deviceGames: DEVICE_GAMES,
    });
    useCommunityStore.setState({ actor: 'Buffy', snapshot, loaded: true, loading: false, error: null });
    render(
      <MemoryRouter initialEntries={['/friends?tab=discover']}>
        <Routes>
          <Route path="/friends" element={<FriendsPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { name: 'Trouver des joueurs' });
    expect(screen.getAllByRole('listitem')).toHaveLength(8);
    expect(screen.getByText('Page 1 sur 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getByText('Page 2 sur 2')).toBeInTheDocument();
  });

  it('modifie le profil (pseudo affiché, pseudo unique, confidentialité) et gère l’avatar', async () => {
    const initial = localCommunityBackend.load(context('Buffy'));
    localCommunityBackend.updateProfile('Buffy', { avatarUrl: TINY_PNG });
    useCommunityStore.getState().reset();

    seedLauncher();
    window.location.hash = '#/profile?tab=personnalisation';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Mon profil' })).toBeInTheDocument();
    await waitFor(() => expect(useCommunityStore.getState().snapshot?.me.avatarUrl).toBe(TINY_PNG));

    fireEvent.change(screen.getByLabelText('Pseudo d’affichage'), {
      target: { value: 'Buffy Nouvelle' },
    });
    fireEvent.change(screen.getByLabelText('Pseudo unique'), { target: { value: 'Buffy_New' } });
    fireEvent.change(screen.getByLabelText('Description personnelle'), {
      target: { value: 'Amateure de jeux indépendants.' },
    });
    fireEvent.change(screen.getByLabelText('Visibilité : Bibliothèque de jeux'), {
      target: { value: 'private' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer les modifications/i }));
    await waitFor(() => {
      const me = useCommunityStore.getState().snapshot?.me;
      expect(me?.displayName).toBe('Buffy Nouvelle');
      expect(me?.username).toBe('buffy_new');
      expect(me?.bio).toBe('Amateure de jeux indépendants.');
      expect(me?.privacy.library).toBe('private');
    });
    // L'identité interne et le lien avec le compte local n'ont pas changé.
    expect(useCommunityStore.getState().snapshot?.me.id).toBe(initial.me.id);
    // Les autres vues respectent la confidentialité immédiatement.
    const alexView = localCommunityBackend.load(context('Alex'));
    const buffyInAlex = alexView.profiles.find((profile) => profile.id === initial.me.id);
    expect(buffyInAlex?.displayName).toBe('Buffy Nouvelle');
    expect(buffyInAlex?.username).toBe('buffy_new');
    expect(buffyInAlex?.libraryGameIds).toBeNull();

    // Unicité du pseudo unique : refus côté interface et aucun changement enregistré.
    fireEvent.change(screen.getByLabelText('Pseudo unique'), { target: { value: 'alex' } });
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer les modifications/i }));
    expect((await screen.findAllByText(/déjà utilisé/i)).length).toBeGreaterThan(0);
    expect(await screen.findByText(/Enregistrement impossible/i)).toBeInTheDocument();
    expect(useCommunityStore.getState().snapshot?.me.username).toBe('buffy_new');

    // Suppression de la photo de profil.
    fireEvent.click(screen.getByRole('button', { name: /Supprimer la photo/i }));
    await waitFor(() => {
      expect(useCommunityStore.getState().snapshot?.me.avatarUrl).toBeNull();
    });
  });

  it('réserve l’attribution manuelle des badges au super administrateur', async () => {
    window.location.hash = '#/admin/badges';
    render(<App />);
    expect(await screen.findByText('Accès refusé')).toBeInTheDocument();
  });

  it('permet au super administrateur d’attribuer puis de retirer un badge manuel', async () => {
    const snapshot = localCommunityBackend.load(context('Admin'));
    const buffyId = snapshot.profiles.find((profile) => profile.username === 'buffy')!.id;
    seedLauncher(adminAccount);
    window.location.hash = '#/admin/badges';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Administration des badges' })).toBeInTheDocument();
    await waitFor(() => expect(useCommunityStore.getState().snapshot).not.toBeNull());

    fireEvent.change(screen.getByLabelText('Profil à gérer'), { target: { value: buffyId } });
    const noteInputs = screen.getAllByLabelText('Note pour Fondateur');
    fireEvent.change(noteInputs[0], { target: { value: 'Fondateur historique' } });
    const awardButtons = screen.getAllByRole('button', { name: /Attribuer ce badge/i });
    fireEvent.click(awardButtons[0]);

    await waitFor(() => {
      const buffy = localCommunityBackend
        .load(context('Admin'))
        .profiles.find((profile) => profile.id === buffyId);
      const founder = buffy?.badges?.find((award) => award.badgeId === 'fondateur');
      expect(founder?.awardedBy).toBe('admin');
      expect(founder?.note).toBe('Fondateur historique');
    });
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /Retirer ce badge/i }).length).toBeGreaterThan(0),
    );
    fireEvent.click(screen.getAllByRole('button', { name: /Retirer ce badge/i })[0]);
    await waitFor(() => {
      const buffy = localCommunityBackend
        .load(context('Admin'))
        .profiles.find((profile) => profile.id === buffyId);
      expect(buffy?.badges?.some((award) => award.badgeId === 'fondateur')).toBeFalsy();
    });
  });

  it('affiche un profil public, les badges, l’activité et les actions d’amitié', async () => {
    const snapshot = localCommunityBackend.load(context('Buffy'));
    const alex = snapshot.profiles.find((profile) => profile.username === 'alex')!;
    localCommunityBackend.updateProfile('Alex', { bio: 'Bonjour, je teste des jeux.' });
    const fresh = localCommunityBackend.load(context('Buffy'));
    useCommunityStore.setState({ actor: 'Buffy', snapshot: fresh, loaded: true, loading: false, error: null });
    render(
      <MemoryRouter initialEntries={['/profile/alex']}>
        <Routes>
          <Route path="/profile/:username" element={<PublicProfilePage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: alex.displayName })).toBeInTheDocument();
    expect(screen.getByText('@alex')).toBeInTheDocument();
    expect(screen.getByText('Bonjour, je teste des jeux.')).toBeInTheDocument();

    // Confidentialité par défaut : activité réservée aux amis.
    fireEvent.click(screen.getByRole('tab', { name: /Activité/i }));
    expect(await screen.findByText(/Cette activité est réservée aux amis/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Badges/i }));
    expect(screen.getByText(/badge\(s\) visible\(s\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Ajouter en ami/i }));
    await waitFor(() => {
      expect(screen.getByText('Demande envoyée')).toBeInTheDocument();
    });
  });
});

describe('suppression des éditeurs et conservation des anciennes données', () => {
  it('ne contient plus aucun éditeur, dépendance ni ressource associée', () => {
    const root = resolve(__dirname, '..', '..');
    const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const allDeps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
    for (const removed of [
      '@ffmpeg/core',
      '@ffmpeg/ffmpeg',
      'esbuild-wasm',
      'fabric',
      'monaco-editor',
      'three',
      '@types/three',
    ]) {
      expect(allDeps[removed]).toBeUndefined();
    }
    expect(existsSync(resolve(root, 'src/studio'))).toBe(false);
    expect(existsSync(resolve(root, 'public/studio'))).toBe(false);
    expect(BACKGROUND_PAGE_KEYS.has('studio')).toBe(false);
  });

  it('redirige les anciennes routes d’édition sans bouton mort', async () => {
    window.location.hash = '#/studio';
    render(<App />);
    expect(await screen.findByRole('heading', { name: /Bienvenue, Boss/i })).toBeInTheDocument();
    expect(screen.queryByText(/Éditeur de|Studio de création|monaco/i)).not.toBeInTheDocument();
    expect(window.location.hash).toBe('#/');
  });

  it('laisse intactes les anciennes données des comptes et jeux locaux', async () => {
    const legacyAccounts = JSON.stringify(ACCOUNTS);
    window.localStorage.setItem('gl.launcher.accounts.v1', legacyAccounts);
    const snapshotBefore = JSON.stringify(GAMES);
    const accountsBefore = useLauncherStore.getState().accounts;

    await useCommunityStore.getState().load();
    const store = useCommunityStore.getState();
    expect(store.snapshot?.me.libraryGameIds).toEqual(GAMES.map((game) => game.id));
    expect(JSON.stringify(useLauncherStore.getState().games)).toBe(snapshotBefore);
    expect(useLauncherStore.getState().accounts).toBe(accountsBefore);
    expect(window.localStorage.getItem('gl.launcher.accounts.v1')).toBe(legacyAccounts);
    expect(useLauncherStore.getState().profile?.createdAt).toBe(OLD_DATE);

    // Modifier le profil communautaire ne modifie pas le compte local (auth).
    act(() => {
      localCommunityBackend.updateProfile('Buffy', { displayName: 'Buffy Communauté' });
    });
    await act(async () => {
      await useCommunityStore.getState().load();
    });
    expect(useLauncherStore.getState().profile?.displayName).toBe('Buffy');
    expect(useLauncherStore.getState().accounts[0].displayName).toBe('Buffy');
  });

  it('s’adapte aux petites et grandes largeurs de fenêtre sans erreur', async () => {
    const originalWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 390 });
    window.dispatchEvent(new Event('resize'));
    window.location.hash = '#/';
    const { unmount } = render(<App />);
    expect(await screen.findByRole('heading', { name: /Bienvenue, Boss/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ouvrir le menu' })).toBeInTheDocument();
    expect(document.querySelector('aside')?.className).toMatch(/hidden.*lg:block/);
    unmount();

    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1920 });
    window.dispatchEvent(new Event('resize'));
    window.location.hash = '#/catalog';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Catalogue' })).toBeInTheDocument();
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: originalWidth });
    window.dispatchEvent(new Event('resize'));
  });
});
