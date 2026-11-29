// Logique pure du moteur : elle servira aussi à catégoriser les opérations importées.

/**
 * Texte réduit pour la comparaison : sans majuscules ni accents, espaces répétées
 * réunies. Les relevés écrivent souvent « PEAGE » en capitales et sans accent.
 * La recherche reste littérale : un mot-clé n'est jamais une expression régulière.
 */
export function normalizeForMatch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Ce qui décide si une règle atteint une transaction. */
export interface MatchRule {
  /** Mot-clé déjà normalisé. */
  needle: string;
  /** `null` : tous les comptes. */
  accountId: string | null;
}

export interface OutcomeRule extends MatchRule {
  tagId: string | null;
  replacementLabel: string | null;
}

export interface MatchTarget {
  accountId: string;
  /** Libellé bancaire déjà normalisé. */
  haystack: string;
}

export interface Outcome {
  tagId: string | null;
  label: string | null;
}

/** Indique si la règle atteint la transaction. */
export function ruleMatches(rule: MatchRule, target: MatchTarget): boolean {
  // Un mot-clé vide serait contenu dans tous les libellés.
  if (rule.needle === "") return false;
  if (rule.accountId !== null && rule.accountId !== target.accountId) return false;
  return target.haystack.includes(rule.needle);
}

/**
 * Tag et libellé d'une transaction. Les règles sont données de la plus
 * prioritaire à la moins prioritaire. La priorité ne départage que les vrais
 * conflits : chaque action vient de la première règle qui la définit.
 */
export function resolveOutcome(rules: readonly OutcomeRule[], target: MatchTarget): Outcome {
  let tagId: string | null = null;
  let label: string | null = null;

  for (const rule of rules) {
    if (!ruleMatches(rule, target)) continue;
    tagId ??= rule.tagId;
    label ??= rule.replacementLabel;
    if (tagId !== null && label !== null) break;
  }
  return { tagId, label };
}
