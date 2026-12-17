/**
 * Messages contextuels de la mascotte Onyx (le Boss en noir).
 * Onyx appelle toujours l'utilisateur « Boss ». Chaque contexte possède
 * plusieurs variantes : on évite de répéter immédiatement le même message.
 * Les tirages ne sont pas des données utilisateur : seul l'index du dernier
 * message par contexte est mémorisé localement.
 */

export type OnyxExpression =
  | 'neutral'
  | 'content'
  | 'surprised'
  | 'focused'
  | 'confused'
  | 'tired'
  | 'proud'
  | 'curious'
  | 'disappointed'
  | 'thinking';

export interface OnyxLine {
  text: string;
  expression: OnyxExpression;
}

export type OnyxContext =
  | 'welcome'
  | 'login'
  | 'loading'
  | 'home'
  | 'homeEmpty'
  | 'scanIdle'
  | 'scanRunning'
  | 'scanDone'
  | 'scanUnknown'
  | 'downloads'
  | 'publish'
  | 'publishDraft'
  | 'publishPending'
  | 'publishSuccess'
  | 'publishError'
  | 'launch'
  | 'error'
  | 'success'
  | 'update'
  | 'guideIntro'
  | 'notifications'
  | 'pinned'
  | 'lite'
  | 'profile'
  | 'presets'
  | 'theme'
  | 'search'
  | 'widgets';

export const ONYX_MESSAGES: Record<OnyxContext, OnyxLine[]> = {
  welcome: [
    { text: 'Bienvenue, Boss ! On installe ton quartier général Onyx Boot ?', expression: 'content' },
    { text: 'Salut Boss. Ton espace Onyx t’attend, prêt à démarrer.', expression: 'content' },
    { text: 'Boss, ton compte local est prêt en quelques secondes.', expression: 'neutral' },
  ],
  login: [
    { text: 'Content de te revoir, Boss.', expression: 'content' },
    { text: 'Ton mot de passe, Boss, et on repart.', expression: 'neutral' },
    { text: 'C’est bien toi, Boss ? Entre et on continue.', expression: 'curious' },
  ],
  loading: [
    { text: 'Je prépare tout, Boss…', expression: 'thinking' },
    { text: 'Deux secondes, Boss, je charge la bibliothèque.', expression: 'neutral' },
    { text: 'Onyx Boot s’allume, Boss.', expression: 'content' },
  ],
  home: [
    { text: 'Tout est prêt, Boss.', expression: 'content' },
    { text: 'Boss, on reprend où on s’était arrêtés ?', expression: 'neutral' },
    { text: 'Ta sélection du jour est prête, Boss.', expression: 'proud' },
    { text: 'Ravi de te revoir, Boss.', expression: 'content' },
  ],
  homeEmpty: [
    { text: 'Boss, j’ai trouvé de nouveaux jeux sur ton ordinateur. On lance un scan ?', expression: 'content' },
    { text: 'Bibliothèque vide, Boss. On ajoute ton premier jeu ?', expression: 'neutral' },
    { text: 'Un petit scan, Boss ? Je repère les jeux sans rien toucher.', expression: 'thinking' },
  ],
  scanIdle: [
    { text: 'Boss, je peux analyser ton ordinateur sans rien modifier.', expression: 'neutral' },
    { text: 'Prêt à fouiller, Boss. Je te montre tout, tu décides.', expression: 'content' },
  ],
  scanRunning: [
    { text: 'Je fouille l’ordinateur, Boss. Je ne touche à rien.', expression: 'thinking' },
    { text: 'Analyse en cours, Boss. Chaque programme est classé avant d’être proposé.', expression: 'focused' },
  ],
  scanDone: [
    { text: 'Boss, {count} élément(s) repéré(s) : {games} jeu(x), {unknown} à identifier.', expression: 'proud' },
    { text: 'Scan terminé, Boss. {games} jeu(x) reconnu(s) et {count} élément(s) au total.', expression: 'content' },
    { text: 'J’ai regardé partout, Boss : {games} jeu(x) reconnu(s), rien n’est ajouté sans ton accord.', expression: 'neutral' },
  ],
  scanUnknown: [
    { text: 'Boss, certains programmes restent à identifier. Un coup d’œil ?', expression: 'thinking' },
    { text: 'Je ne connais pas tout, Boss. Confirme-moi ce que sont ces éléments.', expression: 'curious' },
  ],
  downloads: [
    { text: 'Tes jeux sont prêts, Boss.', expression: 'content' },
    { text: 'Tout est installé, Boss. Il ne reste plus qu’à jouer.', expression: 'proud' },
    { text: 'Ton téléchargement est terminé, Boss.', expression: 'content' },
  ],
  publish: [
    { text: 'Boss, ton jeu mérite une belle fiche. On la prépare ensemble ?', expression: 'content' },
    { text: 'Assistant de publication prêt, Boss. Avance étape par étape.', expression: 'neutral' },
    { text: 'Un jeu à publier, Boss ? Je te guide jusqu’à l’envoi.', expression: 'thinking' },
  ],
  publishDraft: [
    { text: 'Brouillon enregistré, Boss. Tu peux revenir quand tu veux.', expression: 'proud' },
    { text: 'Ton brouillon est gardé au chaud, Boss.', expression: 'content' },
  ],
  publishPending: [
    { text: 'Envoyé au Super Admin, Boss. Réponse bientôt.', expression: 'content' },
    { text: 'C’est parti, Boss ! La validation administrative suit son cours.', expression: 'proud' },
  ],
  publishSuccess: [
    { text: 'Bien joué, Boss ! Ton jeu est publié.', expression: 'proud' },
    { text: 'Ton jeu est en ligne, Boss. Bravo !', expression: 'content' },
  ],
  publishError: [
    { text: 'Oups, Boss. Un point bloque encore la publication.', expression: 'surprised' },
    { text: 'Ça ne valide pas encore, Boss. Regarde les champs signalés.', expression: 'thinking' },
  ],
  launch: [
    { text: 'Bonne partie, Boss !', expression: 'content' },
    { text: 'C’est lancé, Boss. Amuse-toi bien.', expression: 'proud' },
  ],
  error: [
    { text: 'Oups, Boss. Quelque chose a coincé.', expression: 'surprised' },
    { text: 'Ça n’a pas marché, Boss. Regarde le message juste au-dessus.', expression: 'disappointed' },
  ],
  success: [
    { text: 'Bien joué, Boss !', expression: 'proud' },
    { text: 'Joli travail, Boss.', expression: 'content' },
  ],
  update: [
    { text: 'Une mise à jour t’attend, Boss.', expression: 'content' },
    { text: 'Nouvelle version prête, Boss. Je m’en occupe ?', expression: 'neutral' },
  ],
  guideIntro: [
    { text: 'Salut Boss, moi c’est Onyx. Je te fais visiter Onyx Boot ?', expression: 'content' },
    { text: 'Boss ! Envie d’un tour guidé ? Je t’explique tout, sans pression.', expression: 'neutral' },
  ],
  notifications: [
    { text: 'Boss, il y a quelque chose à vérifier dans tes notifications.', expression: 'curious' },
    { text: 'Tout est rangé, Boss. Les nouvelles importantes t’attendent.', expression: 'neutral' },
  ],
  pinned: [
    { text: 'Boss, cette info reste épinglée jusqu’à ce que tu la traites.', expression: 'focused' },
    { text: 'Un rappel est épinglé pour toi, Boss. Tu peux le réduire ou le fermer.', expression: 'neutral' },
  ],
  lite: [
    { text: 'Mode Lite activé, Boss. Je garde l’essentiel et je coupe le décor.', expression: 'focused' },
    { text: 'Boss, je passe en mode Lite pour économiser la batterie.', expression: 'neutral' },
  ],
  profile: [
    { text: 'Profil activé, Boss. L’interface s’adapte tout de suite.', expression: 'content' },
    { text: 'Nouveau mode, Boss. Tes widgets et raccourcis suivent.', expression: 'proud' },
  ],
  presets: [
    { text: 'Boss, ton preset est prêt à être partagé.', expression: 'proud' },
    { text: 'Un preset à importer, Boss ? Je te montre d’abord ce qui change.', expression: 'curious' },
  ],
  theme: [
    { text: 'Boss, ce thème a de l’allure. Je vérifie les contrastes ?', expression: 'curious' },
    { text: 'Ton thème est appliqué, Boss. La lisibilité reste prioritaire.', expression: 'content' },
  ],
  search: [
    { text: 'Boss, tape un calcul, un minuteur ou un jeu : je trouve vite.', expression: 'focused' },
    { text: 'La recherche instantanée est prête, Boss.', expression: 'content' },
  ],
  widgets: [
    { text: 'Boss, tes widgets sont prêts. Place-les comme tu veux.', expression: 'content' },
    { text: 'Un widget à ajouter, Boss ? Horloge, notes, minuteur…', expression: 'neutral' },
  ],
};

const EXPRESSIONS: OnyxExpression[] = [
  'neutral',
  'content',
  'surprised',
  'focused',
  'confused',
  'tired',
  'proud',
  'curious',
  'disappointed',
  'thinking',
];
for (const lines of Object.values(ONYX_MESSAGES)) {
  for (const line of lines) {
    if (!EXPRESSIONS.includes(line.expression)) line.expression = 'content';
  }
}

export const ONYX_MESSAGE_STORAGE_KEY = 'gl.launcher.mascot.v1';

export interface OnyxMessageOptions {
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  random?: () => number;
  storageKey?: string;
}

interface MascotMemory {
  last: Record<string, number>;
}

function readMemory(storage: Pick<Storage, 'getItem'> | null, key: string): MascotMemory {
  if (!storage) return { last: {} };
  try {
    const raw = storage.getItem(key);
    if (!raw) return { last: {} };
    const parsed = JSON.parse(raw) as Partial<MascotMemory>;
    if (!parsed || typeof parsed !== 'object' || !parsed.last || typeof parsed.last !== 'object') {
      return { last: {} };
    }
    const last: Record<string, number> = {};
    for (const [context, value] of Object.entries(parsed.last)) {
      if (typeof value === 'number' && Number.isFinite(value)) last[context] = value;
    }
    return { last };
  } catch {
    return { last: {} };
  }
}

function writeMemory(storage: Pick<Storage, 'setItem'> | null, key: string, memory: MascotMemory): void {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(memory));
  } catch {
    // Stockage indisponible : le tirage reste simplement non mémorisé.
  }
}

export function formatOnyxMessage(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

/**
 * Choisit le message suivant pour un contexte. La variante immédiatement
 * précédente n'est jamais resservie tant qu'il existe une autre variante.
 */
export function nextOnyxMessage(
  context: OnyxContext,
  vars?: Record<string, string | number>,
  options: OnyxMessageOptions = {},
): OnyxLine {
  const pool = ONYX_MESSAGES[context];
  const storageKey = options.storageKey ?? ONYX_MESSAGE_STORAGE_KEY;
  const storage =
    options.storage !== undefined
      ? options.storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  const random = options.random ?? Math.random;
  const memory = readMemory(storage, storageKey);
  const previous = memory.last[context];
  let index = 0;
  if (pool.length > 1) {
    const offset = 1 + Math.floor(Math.min(0.999999, Math.max(0, random())) * (pool.length - 1));
    index = typeof previous === 'number' && previous >= 0 && previous < pool.length
      ? (previous + offset) % pool.length
      : Math.floor(Math.min(0.999999, Math.max(0, random())) * pool.length);
    if (index === previous) index = (index + 1) % pool.length;
  }
  memory.last[context] = index;
  writeMemory(storage, storageKey, memory);
  const line = pool[index];
  return { text: formatOnyxMessage(line.text, vars), expression: line.expression };
}

/** Réinitialise la mémoire des messages (tests et réglage « oublier »). */
export function resetOnyxMessagesForTests(storage?: Pick<Storage, 'removeItem'> | null): void {
  const target = storage !== undefined ? storage : typeof window !== 'undefined' ? window.localStorage : null;
  try {
    target?.removeItem(ONYX_MESSAGE_STORAGE_KEY);
  } catch {
    // rien à faire
  }
}
