// Les montants sont des entiers en centimes : aucun calcul ne passe par un
// nombre à virgule, qui fausserait les centimes.

/** Plus grand montant que la base peut enregistrer (entier sur 32 bits). */
export const MAX_AMOUNT_CENTS = 2_147_483_647;

/**
 * Signe, partie entière, puis au plus deux décimales après une virgule ou un point.
 * Une virgule restée en fin de saisie (« 12, ») ne change pas le montant.
 */
const AMOUNT_PATTERN = /^([+-]?)(\d{1,10})(?:[.,](\d{0,2}))?$/;

const EURO_FORMAT = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/** Convertit une saisie comme « -1 234,56 € » en centimes ; `null` si elle est illisible. */
export function parseAmountToCents(input: string): number | null {
  // `\s` couvre aussi les espaces insécables copiées depuis un relevé.
  const match = AMOUNT_PATTERN.exec(input.replace(/[\s€]/g, ""));
  if (!match) return null;
  const [, sign, units, decimals = ""] = match;

  const cents = Number(units) * 100 + Number(decimals.padEnd(2, "0"));
  if (cents > MAX_AMOUNT_CENTS) return null;
  // `0 - cents` évite le « -0 » qu'afficherait une saisie comme « -0,00 ».
  return sign === "-" ? 0 - cents : cents;
}

/** Montant affiché en euros, par exemple « 1 234,56 € ». */
export function formatCents(cents: number): string {
  return EURO_FORMAT.format(cents / 100);
}

/** Montant précédé de son signe, par exemple « +12,50 € » ; zéro n'en a pas. */
export function formatSignedCents(cents: number): string {
  return `${cents > 0 ? "+" : ""}${formatCents(cents)}`;
}

/** Montant tel qu'on le saisit, pour préremplir un champ : « -1234,56 ». */
export function formatCentsForInput(cents: number): string {
  const absolute = Math.abs(cents);
  const units = Math.trunc(absolute / 100);
  const decimals = String(absolute % 100).padStart(2, "0");
  return `${cents < 0 ? "-" : ""}${units},${decimals}`;
}
