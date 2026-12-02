/*
 * Couleurs des courbes de compte. Aucune n'est proche du bleu de la courbe du solde
 * total, et chacune reste lisible sur fond clair comme sur fond sombre.
 */
export const ACCOUNT_CURVE_COLORS = [
  "#f59e0b",
  "#14b8a6",
  "#a855f7",
  "#ec4899",
  "#84cc16",
  "#f97316",
  "#06b6d4",
  "#ef4444",
] as const;

/** Couleur du compte placé à ce rang ; elles se répètent au-delà de huit comptes. */
export function accountColor(index: number): string {
  return ACCOUNT_CURVE_COLORS[index % ACCOUNT_CURVE_COLORS.length]!;
}
