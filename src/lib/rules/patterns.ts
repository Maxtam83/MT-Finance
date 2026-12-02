/*
 * Une règle peut reconnaître plusieurs mots-clés (« mcdo », « burger king », « kfc »).
 * Ils sont enregistrés dans le champ chiffré `pattern`, un par ligne : un mot-clé
 * saisi sur une ligne ne contient jamais de saut de ligne, et une règle créée avec
 * un seul mot-clé reste lisible telle quelle.
 */

const SEPARATOR = "\n";

/** Mots-clés d'une règle, tels qu'enregistrés ou saisis, sans ligne vide. */
export function splitPatterns(stored: string): string[] {
  return stored
    .split(/\r?\n/)
    .map((keyword) => keyword.trim())
    .filter((keyword) => keyword !== "");
}

/** Texte enregistré pour une liste de mots-clés. */
export function joinPatterns(keywords: readonly string[]): string {
  return keywords.join(SEPARATOR);
}
