import type { CsvRow } from "@/lib/import/csv";
import { cleanLabel, findPurchaseDate, readAmount, readDate, required } from "@/lib/import/fields";
import type { ImportLine, ParsedStatement } from "@/lib/import/types";
import { normalizeForMatch } from "@/lib/rules/matching";

/*
 * Export CSV de BoursoBank. Deux colonnes s'appellent « Solde » : la première est
 * le montant, la seconde le solde en fin de journée. Les colonnes sont donc lues
 * par leur place. Les libellés et catégories « suggérés » sont ignorés.
 */

const COLUMNS = { date: 0, valueDate: 1, label: 2, amount: 6 } as const;

/** En-tête attendu aux places lues, sans accents ni majuscules. */
const HEADER: readonly [number, string][] = [
  [COLUMNS.date, "date operation"],
  [COLUMNS.valueDate, "date valeur"],
  [COLUMNS.label, "libelle"],
  [COLUMNS.amount, "solde"],
];

/** Indique si la première ligne est celle d'un export BoursoBank. */
export function isBoursoBank(header: CsvRow): boolean {
  return HEADER.every(([index, name]) => normalizeForMatch(header.cells[index] ?? "") === name);
}

/** Lit les opérations d'un export BoursoBank, tenu en euros. */
export function parseBoursoBank([, ...rows]: readonly CsvRow[]): ParsedStatement {
  const lines = rows.map(({ line, cells }): ImportLine => {
    const where = `Ligne ${line}`;
    // Une ligne non vide a toujours une première colonne.
    const booked = required(readDate(cells[COLUMNS.date]!), where, "date");
    // La date de valeur est la date retenue ; à défaut, la date d'opération.
    const date = readDate(cells[COLUMNS.valueDate] ?? "") ?? booked;
    const label = cleanLabel(cells[COLUMNS.label] ?? "");
    return {
      date,
      purchaseDate: findPurchaseDate(label, date),
      amount: required(readAmount(cells[COLUMNS.amount] ?? ""), where, "montant"),
      label,
      bankId: null,
      stamp: null,
    };
  });

  return { source: "BOURSOBANK_CSV", lines, skipped: [], warnings: [] };
}
