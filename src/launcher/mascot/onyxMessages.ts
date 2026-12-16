/**
 * Messages contextuels de la mascotte Onyx.
 * Onyx appelle toujours l'utilisateur « Boss ». Chaque contexte possède
 * plusieurs variantes : on évite de répéter immédiatement le même message.
 * Les tirages ne sont pas des données utilisateur : seul l'index du dernier
 * message par contexte est mémorisé localement.
 */

export type OnyxExpression =
  | 'neutral'
  | 'happy'
  | 'success'
  | 'thinking'
  | 'alert'
  | 'sleepy'
  | 'wink';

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
  | 'guideIntro';

export const ONYX_MESSAGES: Record<OnyxContext, OnyxLine[]> = {
  welcome: [
    { text: 'Bienvenue, Boss ! On installe ton quartier général Onyx Boot ?', expression: 'happy' },
    { text: 'Salut Boss. Ton espace Onyx t’attend, prêt à démarrer.', expression: 'happy' },
    { text: 'Boss, ton compte local est prêt en quelques secondes.', expression: 'neutral' },
  ],
  login: [
    { text: 'Content de te revoir, Boss.', expression: 'happy' },
    { text: 'Ton mot de passe, Boss, et on repart.', expression: 'neutral' },
    { text: 'C’est bien toi, Boss ? Entre et on continue.', expression: 'wink' },
  ],
  loading: [
    { text: 'Je prépare tout, Boss…', expression: 'thinking' },
    { text: 'Deux secondes, Boss, je charge la bibliothèque.', expression: 'neutral' },
    { text: 'Onyx Boot s’allume, Boss.', expression: 'happy' },
  ],
  home: [
    { text: 'Tout est prêt, Boss.', expression: 'happy' },
    { text: 'Boss, on reprend où on s’était arrêtés ?', expression: 'neutral' },
    { text: 'Ta sélection du jour est prête, Boss.', expression: 'success' },
    { text: 'Ravi de te revoir, Boss.', expression: 'wink' },
  ],
  homeEmpty: [
    { text: 'Boss, j’ai trouvé de nouveaux jeux sur ton ordinateur. On lance un scan ?', expression: 'happy' },
    { text: 'Bibliothèque vide, Boss. On ajoute ton premier jeu ?', expression: 'neutral' },
    { text: 'Un petit scan, Boss ? Je repère les jeux sans rien toucher.', expression: 'thinking' },
  ],
  scanIdle: [
    { text: 'Boss, je peux analyser ton ordinateur sans rien modifier.', expression: 'neutral' },
    { text: 'Prêt à fouiller, Boss. Je te montre tout, tu décides.', expression: 'happy' },
  ],
  scanRunning: [
    { text: 'Je fouille l’ordinateur, Boss. Je ne touche à rien.', expression: 'thinking' },
    { text: 'Analyse en cours, Boss. Chaque programme est classé avant d’être proposé.', expression: 'neutral' },
  ],
  scanDone: [
    { text: 'Boss, {count} élément(s) repéré(s) : {games} jeu(x), {unknown} à identifier.', expression: 'success' },
    { text: 'Scan terminé, Boss. {games} jeu(x) reconnu(s) et {count} élément(s) au total.', expression: 'happy' },
    { text: 'J’ai regardé partout, Boss : {games} jeu(x) reconnu(s), rien n’est ajouté sans ton accord.', expression: 'neutral' },
  ],
  scanUnknown: [
    { text: 'Boss, certains programmes restent à identifier. Un coup d’œil ?', expression: 'thinking' },
    { text: 'Je ne connais pas tout, Boss. Confirme-moi ce que sont ces éléments.', expression: 'neutral' },
  ],
  downloads: [
    { text: 'Tes jeux sont prêts, Boss.', expression: 'happy' },
    { text: 'Tout est installé, Boss. Il ne reste plus qu’à jouer.', expression: 'success' },
    { text: 'Ton téléchargement est terminé, Boss.', expression: 'happy' },
  ],
  publish: [
    { text: 'Boss, ton jeu mérite une belle fiche. On la prépare ensemble ?', expression: 'happy' },
    { text: 'Assistant de publication prêt, Boss. Avance étape par étape.', expression: 'neutral' },
    { text: 'Un jeu à publier, Boss ? Je te guide jusqu’à l’envoi.', expression: 'thinking' },
  ],
  publishDraft: [
    { text: 'Brouillon enregistré, Boss. Tu peux revenir quand tu veux.', expression: 'success' },
    { text: 'Ton brouillon est gardé au chaud, Boss.', expression: 'happy' },
  ],
  publishPending: [
    { text: 'Envoyé au Super Admin, Boss. Réponse bientôt.', expression: 'happy' },
    { text: 'C’est parti, Boss ! La validation administrative suit son cours.', expression: 'success' },
  ],
  publishSuccess: [
    { text: 'Bien joué, Boss ! Ton jeu est publié.', expression: 'success' },
    { text: 'Ton jeu est en ligne, Boss. Bravo !', expression: 'happy' },
  ],
  publishError: [
    { text: 'Oups, Boss. Un point bloque encore la publication.', expression: 'alert' },
    { text: 'Ça ne valide pas encore, Boss. Regarde les champs signalés.', expression: 'thinking' },
  ],
  launch: [
    { text: 'Bonne partie, Boss !', expression: 'happy' },
    { text: 'C’est lancé, Boss. Amuse-toi bien.', expression: 'success' },
  ],
  error: [
    { text: 'Oups, Boss. Quelque chose a coincé.', expression: 'alert' },
    { text: 'Ça n’a pas marché, Boss. Regarde le message juste au-dessus.', expression: 'thinking' },
  ],
  success: [
    { text: 'Bien joué, Boss !', expression: 'success' },
    { text: 'Joli travail, Boss.', expression: 'happy' },
  ],
  update: [
    { text: 'Une mise à jour t’attend, Boss.', expression: 'happy' },
    { text: 'Nouvelle version prête, Boss. Je m’en occupe ?', expression: 'neutral' },
  ],
  guideIntro: [
    { text: 'Salut Boss, moi c’est Onyx. Je te fais visiter Onyx Boot ?', expression: 'happy' },
    { text: 'Boss ! Envie d’un tour guidé ? Je t’explique tout, sans pression.', expression: 'neutral' },
  ],
};

// `wave` n'est pas une expression mais une pose : on garde le type strict et
// on remplace toute valeur inconnue par une expression valide.
const EXPRESSIONS: OnyxExpression[] = ['neutral', 'happy', 'success', 'thinking', 'alert', 'sleepy', 'wink'];
for (const lines of Object.values(ONYX_MESSAGES)) {
  for (const line of lines) {
    if (!EXPRESSIONS.includes(line.expression)) line.expression = 'happy';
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
