/**
 * Normalisation commune aux titres scannés et au catalogue de jaquettes.
 *
 * Le titre est réduit à des mots simples : minuscules, sans accents, sans
 * ponctuation, sans année entre parenthèses et sans mention d'édition finale.
 * Deux titres qui désignent le même jeu produisent ainsi la même clé.
 */

const EDITION_SUFFIXES = [
  'game of the year edition',
  'game of the year',
  'goty edition',
  'goty',
  'definitive edition',
  'deluxe edition',
  'digital deluxe edition',
  'ultimate edition',
  'complete edition',
  'enhanced edition',
  'special edition',
  'collector s edition',
  'collectors edition',
  'gold edition',
  'premium edition',
  'standard edition',
  'digital edition',
  'launch edition',
  'early access',
  'remastered',
  'remake',
  'anniversary edition',
  'legendary edition',
  'epic edition',
  'platinum edition',
  'director s cut',
  'directors cut',
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const EDITION_SUFFIX_PATTERN = new RegExp(
  `\\s(?:${EDITION_SUFFIXES.map(escapeRegExp).join('|')})$`,
);

function stripEditionSuffixes(value: string): string {
  let current = value;
  for (let index = 0; index < EDITION_SUFFIXES.length; index += 1) {
    const next = current.replace(EDITION_SUFFIX_PATTERN, '').trim();
    if (!next || next === current) break;
    current = next;
  }
  return current;
}

/**
 * Clé espacée. Les mots restent séparés pour permettre une recherche par
 * suite de mots (« witcher 3 » dans « the witcher 3 wild hunt »).
 */
export function normalizeCoverKey(title: string): string {
  let value = (title || '')
    .replace(/[™®©℠]/g, ' ')
    // Une année entre parenthèses est un désambiguïsateur, pas le nom du jeu.
    .replace(/\(\s*(?:19|20)\d{2}\s*\)/g, ' ')
    .replace(/\[\s*(?:19|20)\d{2}\s*\]/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/\+/g, ' plus ')
    .replace(/#/g, ' sharp ')
    // Sépare les noms d'exécutables collés : Cyberpunk2077, HollowKnight.
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Za-z])(\d)/g, '$1 $2')
    .replace(/(\d)([A-Za-z])/g, '$1 $2')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  value = stripEditionSuffixes(value);
  return value.replace(/\s+/g, ' ').trim();
}

/**
 * Variantes de recherche, de la plus précise à la plus courte. La partie
 * avant un deux-points aide pour les sous-titres, et l'article initial est
 * retiré pour les titres du type « The Witcher 3 ».
 */
export function coverKeyVariants(title: string): string[] {
  const fullKey = normalizeCoverKey(title);
  if (!fullKey) return [];

  const variants = new Set<string>([fullKey]);
  const withoutArticle = fullKey.replace(/^the /, '').trim();
  if (withoutArticle) variants.add(withoutArticle);

  const colon = title.indexOf(':');
  if (colon > 0) {
    const beforeColon = normalizeCoverKey(title.slice(0, colon));
    if (beforeColon && beforeColon !== fullKey) variants.add(beforeColon);
  }

  return [...variants].filter(Boolean);
}
