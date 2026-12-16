/**
 * Comparaison de deux bibliothèques de jeux.
 *
 * La comparaison repose uniquement sur les identifiants uniques des jeux :
 * deux jeux qui portent le même titre mais ont des identifiants différents ne
 * sont jamais considérés comme communs. Quand la bibliothèque de l'autre
 * profil n'est pas visible (`null`), aucune liste n'est calculée.
 */
export type LibraryComparison =
  | { visible: false }
  | {
      visible: true;
      common: string[];
      mineOnly: string[];
      theirsOnly: string[];
    };

export function compareLibraries(
  ownIds: readonly string[],
  otherIds: readonly string[] | null,
): LibraryComparison {
  if (otherIds === null) return { visible: false };
  const ownSet = new Set(ownIds);
  const otherSet = new Set(otherIds);
  return {
    visible: true,
    common: ownIds.filter((id) => otherSet.has(id)),
    mineOnly: ownIds.filter((id) => !otherSet.has(id)),
    theirsOnly: otherIds.filter((id) => !ownSet.has(id)),
  };
}
