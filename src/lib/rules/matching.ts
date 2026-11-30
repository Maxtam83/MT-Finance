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
  /** La règle fait des opérations de relevé qu'elle reconnaît des virements internes. */
  isTransfer: boolean;
}

export interface MatchTarget {
  accountId: string;
  /** Libellé bancaire déjà normalisé. */
  haystack: string;
}

export interface Outcome {
  tagId: string | null;
  label: string | null;
  isTransfer: boolean;
}

/**
 * Condition sous laquelle les règles écrivent le type d'une opération : elle vient
 * d'un relevé sans saisie manuelle à l'origine, et son type n'a jamais été choisi.
 */
export const DERIVED_TYPE = { status: "CONFIRMED", isTypeLocked: false } as const;

/** Indique si le type de cette opération vient des règles et du signe du montant. */
export function hasDerivedType(row: { status: string; isTypeLocked: boolean }): boolean {
  return row.status === DERIVED_TYPE.status && !row.isTypeLocked;
}

/** Type d'une opération de relevé : virement interne si une règle le dit, sinon selon le signe. */
export function importedType(amount: number, isTransfer: boolean) {
  if (isTransfer) return "INTERNAL_TRANSFER";
  return amount < 0 ? "EXPENSE" : "INCOME";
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
  let isTransfer = false;

  for (const rule of rules) {
    if (!ruleMatches(rule, target)) continue;
    tagId ??= rule.tagId;
    label ??= rule.replacementLabel;
    // Une seule règle reconnue suffit : aucune ne retire le virement.
    isTransfer ||= rule.isTransfer;
    if (tagId !== null && label !== null && isTransfer) break;
  }
  return { tagId, label, isTransfer };
}
