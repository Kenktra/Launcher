import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  STEAM_IMAGE_PATHS,
  matchAutoCover,
  parseAppCatalogFile,
  parseGameIndexText,
  resetCoverCatalogCache,
  resolveAutoCover,
  steamCoverUrl,
  steamCoverUrls,
} from '@/launcher/covers/catalog';
import { coverKeyVariants, normalizeCoverKey } from '@/launcher/covers/normalize';

describe('catalogue de jaquettes', () => {
  it('normalise les titres et les éditions', () => {
    expect(normalizeCoverKey('The Witcher 3: Wild Hunt - Game of the Year Edition')).toBe(
      'the witcher 3 wild hunt',
    );
    expect(normalizeCoverKey('DOOM (2016)')).toBe('doom');
    expect(normalizeCoverKey('NARUTO SHIPPUDEN: Ultimate Ninja STORM 4')).toBe(
      'naruto shippuden ultimate ninja storm 4',
    );
    expect(normalizeCoverKey("Tom Clancy's Rainbow Six Siege")).toBe(
      'tom clancy s rainbow six siege',
    );
    expect(normalizeCoverKey('Cyberpunk2077')).toBe('cyberpunk 2077');
    expect(normalizeCoverKey('ELDENRING')).toBe('eldenring');
  });

  it('propose le titre complet, sans article et avant les deux-points', () => {
    const variants = coverKeyVariants('The Witcher 3: Wild Hunt');
    expect(variants).toContain('the witcher 3 wild hunt');
    expect(variants).toContain('witcher 3 wild hunt');
    expect(variants).toContain('the witcher 3');
  });

  it('lit le fichier texte du catalogue Steam', () => {
    const games = parseGameIndexText(
      '# commentaire\nportal 2\t620\nelden ring\t1245620\nligne invalide\n',
    );
    expect(games.get('portal 2')).toBe(620);
    expect(games.get('elden ring')).toBe(1245620);
    expect(games.size).toBe(2);
  });

  it('lit les icônes d’applications et ignore les entrées invalides', () => {
    const apps = parseAppCatalogFile({
      apps: {
        discord: ['https://example.com/discord.png', 'color'],
        vlc: ['https://example.com/vlc.svg', 'mono', 'ff8800'],
        broken: ['ftp://example.com/nope.png', 'color'],
      },
    });
    expect(apps.get('discord')).toEqual({
      url: 'https://example.com/discord.png',
      style: 'color',
    });
    expect(apps.get('vlc')).toEqual({
      url: 'https://example.com/vlc.svg',
      style: 'mono',
      color: 'ff8800',
    });
    expect(apps.has('broken')).toBe(false);
  });

  it('trouve une jaquette Steam exacte', () => {
    const data = { games: new Map([['portal 2', 620]]), apps: new Map() };
    expect(matchAutoCover(data, 'Portal 2')).toMatchObject({
      url: steamCoverUrl(620),
      kind: 'game',
      style: 'steam',
    });
  });

  it('propose onze visuels par jeu Steam', () => {
    const urls = steamCoverUrls(620);
    expect(urls).toHaveLength(11);
    expect(urls[0]).toBe(steamCoverUrl(620));
    expect(new Set(urls).size).toBe(urls.length);
    expect(STEAM_IMAGE_PATHS).toHaveLength(11);
  });

  it('trouve un jeu à partir d’un nom d’exécutable collé', () => {
    const data = { games: new Map([['elden ring', 1245620]]), apps: new Map() };
    expect(matchAutoCover(data, 'ELDENRING')?.url).toBe(steamCoverUrl(1245620));
  });

  it('utilise les raccourcis connus', () => {
    const data = { games: new Map(), apps: new Map() };
    expect(matchAutoCover(data, 'GTA V')?.url).toBe(steamCoverUrl(271590));
  });

  it('préfère le jeu de base pour un sous-titre partiel', () => {
    const data = {
      games: new Map([
        ['the witcher 3 wild hunt', 292030],
        ['the witcher 3 blood and wine', 378648],
      ]),
      apps: new Map(),
    };
    expect(matchAutoCover(data, 'The Witcher 3')?.url).toBe(steamCoverUrl(292030));
  });

  it('trouve une icône d’application après le catalogue Steam', () => {
    const data = {
      games: new Map([['portal 2', 620]]),
      apps: new Map([
        ['discord', { url: 'https://example.com/discord.png', style: 'color' as const }],
      ]),
    };
    expect(matchAutoCover(data, 'Discord')).toMatchObject({
      url: 'https://example.com/discord.png',
      kind: 'app',
      style: 'color',
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
    resetCoverCatalogCache();
  });

  it('met en cache les correspondances et évite de relire le catalogue', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('steam-index.txt')) {
        return { ok: true, text: async () => 'portal 2\t620\n' } as Response;
      }
      return { ok: true, json: async () => ({ apps: {} }) } as Response;
    });
    vi.stubGlobal('fetch', fetchMock);

    const first = await resolveAutoCover('Portal 2');
    expect(first?.url).toBe(steamCoverUrl(620));
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Laisse le cache persistant s'écrire, puis simule un redémarrage.
    await new Promise((resolve) => setTimeout(resolve, 450));
    resetCoverCatalogCache();
    const second = await resolveAutoCover('Portal 2');
    expect(second?.url).toBe(steamCoverUrl(620));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('ne mémorise pas un échec réseau comme une absence de jaquette', async () => {
    const failing = vi.fn(async () => ({ ok: false, status: 503 }) as Response);
    vi.stubGlobal('fetch', failing);
    expect(await resolveAutoCover('Portal 2')).toBeNull();

    const success = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('steam-index.txt')) {
        return { ok: true, text: async () => 'portal 2\t620\n' } as Response;
      }
      return { ok: true, json: async () => ({ apps: {} }) } as Response;
    });
    vi.stubGlobal('fetch', success);
    const match = await resolveAutoCover('Portal 2');
    expect(match?.url).toBe(steamCoverUrl(620));
    expect(success).toHaveBeenCalledTimes(2);
  });
});
