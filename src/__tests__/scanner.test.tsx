import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ScannerPage } from '@/launcher/pages/scanner/ScannerPage';
import { bridge } from '@/launcher/bridge';
import { useLauncherStore } from '@/launcher/store';
import { usePreferencesStore } from '@/launcher/preferences';
import {
  resetScannerStoreForTests,
  useScannerStore,
} from '@/launcher/scanner/store';
import {
  computeScanAnalysis,
  exportRulesJson,
  parseRulesImport,
  signatureKeyFor,
  classifyScanGame,
} from '@/launcher/scanner/engine';
import { readScannerExclusions } from '@/launcher/scanner/storage';
import type { ScannerKnowledgeState } from '@/launcher/scanner/types';
import type { ScanGame } from '@/launcher/types';
import engineSource from '@/launcher/scanner/engine.ts?raw';
import catalogSource from '@/launcher/scanner/catalog.ts?raw';
import storageSource from '@/launcher/scanner/storage.ts?raw';
import * as scannerEngineModule from '@/launcher/scanner/engine';

function makeScanGame(overrides: Partial<ScanGame> & { path: string }): ScanGame {
  const file = overrides.path.split(/[\\/]/).pop() ?? overrides.path;
  return {
    stableKey: `key:${overrides.path}`,
    title: file.replace(/\.[a-z0-9]+$/i, ''),
    platform: 'windows',
    source: 'generic',
    status: 'new',
    sizeBytes: 2_000_000,
    modifiedAt: null,
    firstSeen: '2026-12-16T10:00:00Z',
    lastSeen: '2026-12-16T10:00:00Z',
    metadata: {},
    ...overrides,
  };
}

const EMPTY_STATE: ScannerKnowledgeState = {
  rules: [],
  exclusions: [],
  overrides: [],
  merges: [],
  localIgnores: [],
  localAdded: [],
};

const hadesA = makeScanGame({
  path: 'D:\\SteamLibrary\\steamapps\\common\\Hades II\\Hades2.exe',
  title: 'Hades2',
});
const hadesB = makeScanGame({
  path: 'E:\\Jeux\\Hades II\\Hades2.exe',
  title: 'Hades2',
});
const tf2 = makeScanGame({
  path: 'C:\\Program Files (x86)\\Steam\\steamapps\\appmanifest_440.acf',
  title: 'Team Fortress 2',
  source: 'steam',
  metadata: { appid: '440' },
});
const discord = makeScanGame({
  path: '/usr/share/applications/discord.desktop',
  title: 'Discord',
  platform: 'linux',
  source: 'desktop_entry',
  metadata: { categories: ['Network', 'AudioVideo'] },
});
const vscode = makeScanGame({
  path: '/usr/share/applications/code.desktop',
  title: 'Visual Studio Code',
  platform: 'linux',
  source: 'desktop_entry',
  metadata: { categories: ['Development', 'IDE', 'TextEditor'] },
});
const steamClient = makeScanGame({
  path: 'C:\\Program Files (x86)\\Steam\\steam.exe',
  title: 'Steam',
});
const dolphin = makeScanGame({
  path: 'C:\\Program Files\\Dolphin Emulator\\Dolphin.exe',
  title: 'Dolphin',
});
const commandPrompt = makeScanGame({
  path: 'C:\\Windows\\System32\\cmd.exe',
  title: 'cmd',
});
const unknownWidget = makeScanGame({
  path: 'C:\\Users\\bob\\Documents\\ProjectX\\widget.exe',
  title: 'widget',
});
const programFilesExe = makeScanGame({
  path: 'C:\\Program Files\\Acme\\Acme Tool\\acmetool.exe',
  title: 'Acme Tool',
});
const uninstaller = makeScanGame({
  path: 'C:\\Users\\bob\\AppData\\Local\\Programs\\Ollama\\unins000.exe',
  title: 'unins000',
  source: 'uninstall_entry',
});
const helper = makeScanGame({
  path: 'C:\\Users\\bob\\AppData\\Local\\Discord\\app-1.0.9273\\DiscordSystemHelper.exe',
  title: 'DiscordSystemHelper',
});
const unityGame = makeScanGame({
  path: 'D:\\Games\\IndieQuest\\IndieQuest.exe',
  title: 'IndieQuest',
  metadata: { engine: 'unity' },
});
const genericDesktop = makeScanGame({
  path: '/usr/share/applications/mystery.desktop',
  title: 'Mystery',
  platform: 'linux',
  source: 'desktop_entry',
});

beforeEach(() => {
  window.localStorage.clear();
  resetScannerStoreForTests();
  useLauncherStore.setState({
    ready: true,
    loading: false,
    scanning: false,
    scanProgress: null,
    scanSummary: null,
    scanGames: [],
    games: [],
    locked: false,
    error: null,
    profile: null,
    accounts: [],
  });
});

describe('moteur du scanner intelligent', () => {
  it('classifie jeux, applications, outils, launchers, émulateurs, système, junk et inconnus', () => {
    const { items } = computeScanAnalysis([
      hadesA,
      tf2,
      discord,
      vscode,
      steamClient,
      dolphin,
      commandPrompt,
      uninstaller,
      helper,
      unknownWidget,
    ]);
    const byKey = new Map(items.map((item) => [item.raw.path, item]));
    expect(byKey.get(hadesA.path)?.category).toBe('game');
    expect(byKey.get(tf2.path)?.category).toBe('game');
    expect(byKey.get(discord.path)?.category).toBe('application');
    expect(byKey.get(vscode.path)?.category).toBe('devtool');
    expect(byKey.get(steamClient.path)?.category).toBe('launcher');
    expect(byKey.get(dolphin.path)?.category).toBe('emulator');
    expect(byKey.get(commandPrompt.path)?.category).toBe('system');
    expect(byKey.get(uninstaller.path)?.category).toBe('junk');
    expect(byKey.get(helper.path)?.category).toBe('junk');
    expect(byKey.get(unknownWidget.path)?.category).toBe('unknown');
    for (const item of items) {
      expect(item.confidence).toBeGreaterThanOrEqual(0);
      expect(item.confidence).toBeLessThanOrEqual(100);
    }
  });

  it('ne suppose jamais qu’un exécutable est un jeu et classe les jeux génériques par moteur', () => {
    const program = classifyScanGame(programFilesExe, EMPTY_STATE);
    expect(program.category).toBe('unknown');
    expect(program.recognized).toBeNull();
    expect(program.needsReview).toBe(true);

    const unknown = classifyScanGame(unknownWidget, EMPTY_STATE);
    expect(unknown.category).toBe('unknown');
    expect(unknown.needsReview).toBe(true);
    expect(unknown.confidence).toBeLessThan(35);
    // Aucune règle ne doit ajouter automatiquement un élément inconnu.
    expect(useLauncherStore.getState().games).toHaveLength(0);

    const indie = classifyScanGame(unityGame, EMPTY_STATE);
    expect(indie.category).toBe('game');
    expect(indie.recognized).toBeNull();
    expect(indie.confidence).toBeGreaterThanOrEqual(35);
    expect(indie.reasons.some((reason) => reason.signal === 'Moteur de jeu')).toBe(true);
  });

  it('reconnaît les logiciels connus par exécutable, AppID Steam et catégories .desktop', () => {
    const hades = classifyScanGame(hadesA, EMPTY_STATE);
    expect(hades.recognized).toMatchObject({
      id: 'hades-2',
      officialName: 'Hades II',
      publisher: 'Supergiant Games',
      category: 'game',
    });
    expect(hades.title).toBe('Hades II');
    expect(hades.confidence).toBeGreaterThanOrEqual(76);

    const tf = classifyScanGame(tf2, EMPTY_STATE);
    expect(tf.recognized).toMatchObject({
      id: 'team-fortress-2',
      officialName: 'Team Fortress 2',
      publisher: 'Valve',
    });
    expect(tf.reasons.some((reason) => reason.signal === 'Identifiant Steam')).toBe(true);

    const chat = classifyScanGame(discord, EMPTY_STATE);
    expect(chat.recognized).toMatchObject({
      id: 'discord',
      officialName: 'Discord',
      publisher: 'Discord Inc.',
    });
    expect(chat.reasons.some((reason) => reason.signal === 'Catégorie .desktop')).toBe(true);

    const editor = classifyScanGame(vscode, EMPTY_STATE);
    expect(editor.recognized?.id).toBe('vscode');
    expect(editor.category).toBe('devtool');

    const unknownSteam = makeScanGame({
      path: 'C:\\SteamLibrary\\steamapps\\appmanifest_999999.acf',
      title: 'Jeu Steam Inconnu',
      source: 'steam',
      metadata: { appid: '999999' },
    });
    const steamGame = classifyScanGame(unknownSteam, EMPTY_STATE);
    expect(steamGame.category).toBe('game');
    expect(steamGame.recognized).toMatchObject({
      id: 'steam:999999',
      officialName: 'Jeu Steam Inconnu',
    });
  });

  it('attribue une confiance plus faible aux éléments génériques ou ambigus', () => {
    const hades = classifyScanGame(hadesA, EMPTY_STATE);
    const indie = classifyScanGame(unityGame, EMPTY_STATE);
    const mystery = classifyScanGame(genericDesktop, EMPTY_STATE);
    const unknown = classifyScanGame(unknownWidget, EMPTY_STATE);

    expect(hades.confidence).toBeGreaterThan(indie.confidence);
    expect(indie.confidence).toBeGreaterThan(unknown.confidence);
    expect(mystery.category).toBe('application');
    expect(mystery.confidence).toBeLessThan(60);
    expect(mystery.needsReview).toBe(true);
  });

  it('identifie deux installations du même titre comme doublons sans fusionner leurs chemins', () => {
    const state = { ...EMPTY_STATE };
    const computation = computeScanAnalysis([hadesA, hadesB], state);
    expect(computation.items).toHaveLength(2);
    const [first, second] = computation.items;
    expect(first.recognized?.id).toBe('hades-2');
    expect(second.recognized?.id).toBe('hades-2');
    expect(computation.duplicateGroups).toHaveLength(1);
    expect(computation.duplicateGroups[0].items).toHaveLength(2);
    expect(computation.summary.duplicates).toBe(1);
    expect(first.isDuplicate).toBe(true);
    expect(second.isDuplicate).toBe(true);
    const paths = computation.duplicateGroups[0].items.map((item) => item.launchPath).sort();
    expect(paths).toEqual([hadesA.path, hadesB.path].sort());
    expect(first.path).not.toBe(second.path);
  });

  it('fusionne les doublons en conservant tous les chemins, puis permet de séparer', () => {
    const { duplicateGroups } = computeScanAnalysis([hadesA, hadesB], EMPTY_STATE);
    expect(duplicateGroups).toHaveLength(1);
    useScannerStore.getState().mergeGroup(duplicateGroups[0]);
    const merge = useScannerStore.getState().merges[0];
    expect(merge.paths).toHaveLength(2);
    expect(merge.keys).toHaveLength(2);

    const merged = computeScanAnalysis([hadesA, hadesB], useScannerStore.getState());
    expect(merged.items).toHaveLength(1);
    expect(merged.duplicateGroups).toHaveLength(0);
    expect(merged.items[0].altPaths).toHaveLength(2);
    expect(merged.items[0].altPaths).toEqual(expect.arrayContaining([hadesA.path, hadesB.path]));
    expect(merged.items[0].mergedFrom).toHaveLength(1);

    useScannerStore.getState().unmergeGroup(merge.groupId);
    const restored = computeScanAnalysis([hadesA, hadesB], useScannerStore.getState());
    expect(restored.items).toHaveLength(2);
    expect(restored.duplicateGroups).toHaveLength(1);
  });

  it('mémorise une correction manuelle, la réapplique aux scans suivants et permet de la réinitialiser', () => {
    const before = classifyScanGame(unknownWidget, useScannerStore.getState());
    expect(before.category).toBe('unknown');

    const key = signatureKeyFor(unknownWidget);
    useScannerStore.getState().upsertRule({
      signatureKey: key,
      category: 'game',
      title: 'Project X',
      launchPath: 'C:\\Users\\bob\\Documents\\ProjectX\\launch.exe',
    });

    const after = computeScanAnalysis([unknownWidget], useScannerStore.getState());
    expect(after.items[0].category).toBe('game');
    expect(after.items[0].title).toBe('Project X');
    expect(after.items[0].learned).toBe(true);
    expect(after.items[0].launchPath).toBe('C:\\Users\\bob\\Documents\\ProjectX\\launch.exe');
    expect(after.items[0].confidence).toBeGreaterThanOrEqual(90);
    expect(after.items[0].reasons.some((reason) => reason.signal === 'Règle apprise')).toBe(true);

    // Le stockage local contient bien la règle, sous le préfixe du scanner.
    const stored = JSON.parse(
      window.localStorage.getItem('gl.launcher.scanner.rules.v1') ?? '[]',
    ) as { signatureKey: string }[];
    expect(stored.some((rule) => rule.signatureKey === key)).toBe(true);

    // Une autre installation de même signature (même nom + mêmes dossiers parents)
    // hérite de la correction sans être fusionnée sur le disque.
    const otherCopy = makeScanGame({
      path: 'D:\\Autre\\Documents\\ProjectX\\widget.exe',
      title: 'widget',
    });
    const inherited = computeScanAnalysis([otherCopy], useScannerStore.getState());
    expect(inherited.items[0].category).toBe('game');
    expect(inherited.items[0].learned).toBe(true);
    expect(inherited.items[0].learned).toBe(true);

    // Correction ponctuelle d'un seul élément : elle prime sur la règle apprise,
    // puis la suppression de la correction laisse de nouveau la règle s'appliquer.
    useScannerStore.getState().setOverride(unknownWidget.stableKey, {
      category: 'devtool',
      title: 'Outil interne',
    });
    const overridden = computeScanAnalysis([unknownWidget], useScannerStore.getState());
    expect(overridden.items[0].category).toBe('devtool');
    expect(overridden.items[0].title).toBe('Outil interne');
    expect(overridden.items[0].learned).toBe(true);
    useScannerStore.getState().clearOverride(unknownWidget.stableKey);
    expect(useScannerStore.getState().overrides).toHaveLength(0);
    expect(classifyScanGame(unknownWidget, useScannerStore.getState()).category).toBe('game');

    useScannerStore.getState().removeRule(key);
    const reset = computeScanAnalysis([unknownWidget], useScannerStore.getState());
    expect(reset.items[0].category).toBe('unknown');
    expect(reset.items[0].learned).toBe(false);
  });

  it('corrige un élément et mémorise la règle via le store', () => {
    useScannerStore.getState().setOverride(unknownWidget.stableKey, { category: 'software' });
    const direct = classifyScanGame(unknownWidget, useScannerStore.getState());
    expect(direct.category).toBe('software');
    expect(direct.needsReview).toBe(false);
    expect(direct.reasons.some((reason) => reason.signal === 'Correction manuelle')).toBe(true);
  });
});

describe('exclusions, apprentissage local et sécurité', () => {
  it('persiste les exclusions et les transmet au scan natif', async () => {
    const store = useScannerStore.getState();
    expect(store.addExclusion('   ')).toBe(false);
    expect(store.addExclusion('D:\\Games\\Pri\nvé')).toBe(false);
    expect(store.addExclusion('D:\\Games\\Privé')).toBe(true);
    expect(store.addExclusion('D:/Games/Privé/')).toBe(false); // déjà présent
    expect(readScannerExclusions()).toEqual(['D:/Games/Privé']);
    expect(window.localStorage.getItem('gl.launcher.scanner.exclusions.v1')).toContain(
      'D:/Games/Privé',
    );

    const excludedItem = makeScanGame({
      path: 'D:\\Games\\Privé\\SecretProject.exe',
      title: 'SecretProject',
    });
    const computation = computeScanAnalysis([hadesA, excludedItem], useScannerStore.getState());
    expect(computation.items.map((item) => item.title)).toContain('Hades II');
    expect(computation.items.map((item) => item.raw.path)).not.toContain(excludedItem.path);

    usePreferencesStore.setState({
      preferences: {
        ...usePreferencesStore.getState().preferences,
        scan: { ...usePreferencesStore.getState().preferences.scan, useCache: false },
      },
    });
    const spy = vi.spyOn(bridge, 'startScan').mockResolvedValue({
      scanned: 0,
      candidates: 0,
      errors: 0,
      cancelled: false,
      timedOut: false,
      durationMs: 1,
    });
    await useLauncherStore.getState().startScan();
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({ exclusions: ['D:/Games/Privé'] }),
    );
    spy.mockRestore();

    useScannerStore.getState().removeExclusion('D:/Games/Privé');
    expect(readScannerExclusions()).toEqual([]);
  });

  it('exporte et importe les règles locales avec une validation de schéma stricte', () => {
    const key = signatureKeyFor(unknownWidget);
    useScannerStore.getState().upsertRule({
      signatureKey: key,
      category: 'game',
      title: 'Project X',
    });
    const exported = useScannerStore.getState().exportRules();
    const parsed = parseRulesImport(exported);
    expect(parsed.ok).toBe(true);
    expect(parsed.rules).toHaveLength(1);
    expect(parsed.rules?.[0].title).toBe('Project X');
    expect(JSON.parse(exported).rules).toEqual(
      JSON.parse(exportRulesJson(useScannerStore.getState().rules)).rules,
    );

    useScannerStore.getState().resetKnowledge();
    expect(useScannerStore.getState().rules).toHaveLength(0);
    const imported = useScannerStore.getState().importRules(exported);
    expect(imported).toEqual({ ok: true, imported: 1 });
    expect(useScannerStore.getState().rules[0].category).toBe('game');

    const invalidPayloads = [
      'pas du json',
      JSON.stringify({ schemaVersion: 2, rules: [] }),
      JSON.stringify({ schemaVersion: 1, rules: [{ signatureKey: key, category: 'pas-une-categorie' }] }),
      JSON.stringify({ schemaVersion: 1, rules: [{ signatureKey: key, category: 'game', publisher: 'X' }] }),
      JSON.stringify({ schemaVersion: 1, rules: [{ signatureKey: key, category: 'game', launchPath: 'a\nb' }] }),
      JSON.stringify({ schemaVersion: 1, rules: 'non' }),
      JSON.stringify({ schemaVersion: 1, rules: [{ signatureKey: '', category: 'game' }] }),
    ];
    for (const payload of invalidPayloads) {
      expect(parseRulesImport(payload).ok).toBe(false);
      expect(useScannerStore.getState().importRules(payload).ok).toBe(false);
    }
    // Les règles ne sont jamais publiées : aucune API de publication globale.
    expect(Object.keys(scannerEngineModule).some((name) => /publish|upload|sync|push/i.test(name))).toBe(false);
  });

  it('n’utilise aucune API d’écriture ou d’exécution de fichiers dans le moteur', () => {
    const sources = `${engineSource}\n${catalogSource}\n${storageSource}`;
    expect(sources).not.toMatch(/node:fs|from ['"]fs['"]|child_process|execSync|spawnSync|writeFileSync|unlinkSync|rmSync|removeFile/);
    // Le moteur est déterministe et pur : deux appels donnent le même résultat.
    const first = computeScanAnalysis([hadesA, unknownWidget], EMPTY_STATE);
    const second = computeScanAnalysis([hadesA, unknownWidget], EMPTY_STATE);
    expect(first.summary).toEqual(second.summary);
    expect(first.items.map((item) => item.category)).toEqual(second.items.map((item) => item.category));
  });
});

describe('interface du scanner intelligent', () => {
  it('affiche le résumé, filtre, corrige, mémorise, ajoute et ignore un élément', async () => {
    useLauncherStore.setState({
      scanGames: [hadesA, unknownWidget, uninstaller],
    });
    render(
      <MemoryRouter>
        <ScannerPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Scanner intelligent' })).toBeInTheDocument();
    expect(screen.getByText('Jeux reconnus')).toBeInTheDocument();
    expect(screen.getByText('Hades II')).toBeInTheDocument();
    expect(screen.getByText('widget')).toBeInTheDocument();
    expect(screen.getByText('unins000')).toBeInTheDocument();
    expect(screen.getByText('Confiance 94 %', { exact: false })).toBeTruthy();
    expect(screen.getByText(/Rien n’est ajouté, modifié ou supprimé automatiquement/)).toBeInTheDocument();

    // Filtre par catégorie « À identifier ».
    fireEvent.click(screen.getByRole('button', { name: /^À identifier \(1\)/ }));
    expect(screen.getByText('widget')).toBeInTheDocument();
    expect(screen.queryByText('Hades II')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Tout \(3\)/ }));

    // Panneau de détail de l'élément inconnu + correction mémorisée.
    const articleOf = (text: string): HTMLElement => {
      const node = screen.getByText(text).closest('article');
      if (!node) throw new Error(`Article introuvable pour « ${text} »`);
      return node as HTMLElement;
    };
    const unknownArticle = articleOf('widget');
    fireEvent.click(within(unknownArticle).getByRole('button', { name: /Détails/ }));
    expect(within(unknownArticle).getByText('Indices de classification')).toBeInTheDocument();
    expect(within(unknownArticle).getByText(/Aucune correspondance connue/)).toBeInTheDocument();

    fireEvent.change(within(unknownArticle).getByLabelText('Nom affiché'), {
      target: { value: 'Projet X' },
    });
    fireEvent.change(within(unknownArticle).getByLabelText('Catégorie'), {
      target: { value: 'game' },
    });
    fireEvent.click(within(unknownArticle).getByRole('button', { name: 'Enregistrer la correction' }));
    expect(
      await within(unknownArticle).findByText(/Correction enregistrée et mémorisée/),
    ).toBeInTheDocument();
    expect(useScannerStore.getState().rules).toHaveLength(1);
    expect(useScannerStore.getState().rules[0]).toMatchObject({
      category: 'game',
      title: 'Projet X',
    });
    expect(screen.getByText('Projet X')).toBeInTheDocument();
    expect(screen.getAllByText('Règle apprise').length).toBeGreaterThan(0);

    // Relancer l'analyse d'un élément.
    fireEvent.click(within(unknownArticle).getByRole('button', { name: /Relancer l’analyse/ }));
    expect(useScannerStore.getState().epoch).toBe(1);
    expect(useScannerStore.getState().lastReanalyzedKey).toBe(unknownWidget.stableKey);

    fireEvent.click(within(unknownArticle).getByRole('button', { name: /Réduire/ }));

    // Ajouter un jeu reconnu à la bibliothèque (mode navigateur, sans faux scan).
    const hadesArticle = articleOf('Hades II');
    fireEvent.click(within(hadesArticle).getByRole('button', { name: 'Ajouter' }));
    await waitFor(() => {
      expect(useLauncherStore.getState().games).toHaveLength(1);
    });
    const added = useLauncherStore.getState().games[0];
    expect(added.title).toBe('Hades II');
    expect(added.metadata.path).toBe(hadesA.path);
    await waitFor(() => {
      expect(within(hadesArticle).getByText('Dans la bibliothèque')).toBeInTheDocument();
    });

    // Ignorer un élément technique.
    const junkArticle = articleOf('unins000');
    fireEvent.click(within(junkArticle).getByRole('button', { name: 'Ignorer' }));
    await waitFor(() => {
      expect(useScannerStore.getState().localIgnores).toContain(uninstaller.stableKey);
    });
    expect(within(junkArticle).getByText('Restaurer')).toBeInTheDocument();

    // Exclure un dossier des prochains scans.
    fireEvent.change(screen.getByPlaceholderText(/Chemin d’un dossier/), {
      target: { value: 'C:\\Users\\bob\\Documents' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Exclure le dossier' }));
    expect(useScannerStore.getState().exclusions).toEqual(['C:/Users/bob/Documents']);
    expect(screen.getByText('C:/Users/bob/Documents')).toBeInTheDocument();
    expect(screen.getByText(/Aucun fichier n’est modifié ni supprimé/)).toBeInTheDocument();

    // Base locale : export et import invalide rejeté.
    fireEvent.click(screen.getByRole('button', { name: /Gérer/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Exporter les règles' }));
    const exportArea = screen.getByLabelText(/Règles exportées/) as HTMLTextAreaElement;
    expect(exportArea.value).toContain('"schemaVersion": 1');
    expect(exportArea.value).toContain('Projet X');
    fireEvent.click(screen.getByRole('button', { name: /Importer des règles/ }));
    fireEvent.change(screen.getByLabelText(/Règles à importer/), {
      target: { value: '{invalide' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Valider l’import' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/JSON invalide/);
  });

  it('affiche les doublons, fusionne en conservant les chemins et sépare si besoin', () => {
    useLauncherStore.setState({ scanGames: [hadesA, hadesB] });
    render(
      <MemoryRouter>
        <ScannerPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Doublons potentiels (1)' })).toBeInTheDocument();
    const mergeButton = screen.getByRole('button', { name: 'Fusionner et conserver les chemins' });
    fireEvent.click(mergeButton);
    expect(useScannerStore.getState().merges).toHaveLength(1);
    expect(useScannerStore.getState().merges[0].paths).toEqual(
      expect.arrayContaining([hadesA.path, hadesB.path]),
    );
    expect(screen.getByRole('heading', { name: 'Doublons fusionnés (1)' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Doublons potentiels (1)' })).not.toBeInTheDocument();
    expect(screen.getAllByText(hadesA.path).length).toBeGreaterThan(0);
    expect(screen.getAllByText(hadesB.path).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Séparer les doublons' }));
    expect(useScannerStore.getState().merges).toHaveLength(0);
    expect(screen.getByRole('heading', { name: 'Doublons potentiels (1)' })).toBeInTheDocument();
  });

  it('affiche un état vide honnête sans résultats inventés', async () => {
    render(
      <MemoryRouter>
        <ScannerPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Aucun élément analysé' })).toBeInTheDocument();
    await waitFor(() => expect(useLauncherStore.getState().scanGames).toEqual([]));
    expect(screen.getByText(/Rien n’est simulé ici/)).toBeInTheDocument();
    expect(screen.getByText(/Le parcours du disque nécessite l’application native/)).toBeInTheDocument();
  });
});
