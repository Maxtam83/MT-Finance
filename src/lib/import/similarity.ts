import { normalizeForMatch } from "@/lib/rules/matching";

/** Mots des relevés qui ne disent rien du commerçant ou du motif. */
const NOISE = new Set([
  "achat", "au", "avec", "avoir", "carte", "cb", "chez", "de", "des", "du", "en", "et", "eur",
  "inst", "instantane", "la", "le", "les", "no", "numero", "paiement", "par", "pour",
  "prelevement", "sepa", "un", "une", "vir", "virement",
]);

/** Longueur à partir de laquelle un mot peut en désigner un autre qu'il commence. */
const MIN_PREFIX = 4;

/** Mots utiles d'un libellé, sans accents, majuscules ni nombres. */
function words(text: string): string[] {
  return normalizeForMatch(text)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 2 && !/^\d+$/.test(word) && !NOISE.has(word));
}

/** « carrefour » désigne « carrefourmarke », comme les relevés qui tronquent ou collent les mots. */
function isSameWord(first: string, second: string): boolean {
  if (first === second) return true;
  if (Math.min(first.length, second.length) < MIN_PREFIX) return false;
  return first.startsWith(second) || second.startsWith(first);
}

/**
 * Part des mots d'un libellé saisi que l'on retrouve dans le libellé bancaire,
 * de 0 à 1. Un libellé saisi sans mot utile vaut 0.
 */
export function labelSimilarity(typed: string, bank: string): number {
  const typedWords = words(typed);
  if (typedWords.length === 0) return 0;
  const bankWords = words(bank);
  // « burgerking » saisi en un mot se retrouve dans « burger king ».
  const compact = typedWords.join("");
  if (compact.length > MIN_PREFIX && bankWords.join("").includes(compact)) return 1;

  const found = typedWords.filter((word) => bankWords.some((other) => isSameWord(word, other)));
  return found.length / typedWords.length;
}
