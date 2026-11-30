import type { CsvRow } from "@/lib/import/csv";
import { cleanLabel, findPurchaseDate, readAmount, readDate, required } from "@/lib/import/fields";
import type { ParsedStatement } from "@/lib/import/types";
import { normalizeForMatch } from "@/lib/rules/matching";

/*
 * Export CSV de La Banque Postale. Un en-tête (numéro de compte, solde) précède
 * le tableau : il est ignoré et ne quitte pas le navigateur.
 */

/** Lignes d'en-tête parmi lesquelles le tableau doit commencer. */
const MAX_PREAMBLE_ROWS = 15;

/** Opération pas encore comptabilisée, par exemple « ACHAT CB EN COURS ». */
const PENDING = /^(?:ACHAT|PAIEMENT|RETRAIT)(?: CB| DAB)? EN COURS\b/i;

/** Rang de la ligne de titres du tableau, ou -1. */
export function findLbpHeader(rows: readonly CsvRow[]): number {
  return rows.slice(0, MAX_PREAMBLE_ROWS).findIndex(({ cells }) => {
    const [date = "", label = "", amount = ""] = cells.map(normalizeForMatch);
    return date === "date" && label.startsWith("libell") && amount === "montant(euros)";
  });
}

/** Lit les opérations qui suivent la ligne de titres. */
export function parseLbp(rows: readonly CsvRow[], headerIndex: number): ParsedStatement {
  const statement: ParsedStatement = { source: "LBP_CSV", lines: [], skipped: [], warnings: [] };

  for (const { line, cells } of rows.slice(headerIndex + 1)) {
    const [day = "", text = "", value = ""] = cells;
    const where = `Ligne ${line}`;
    const date = required(readDate(day.trim()), where, "date");
    const label = cleanLabel(text);
    const amount = required(readAmount(value), where, "montant");

    if (PENDING.test(label)) {
      statement.skipped.push({ reason: "PENDING", date, label, amount });
      continue;
    }
    statement.lines.push({
      date,
      purchaseDate: findPurchaseDate(label, date),
      amount,
      label,
      bankId: null,
      stamp: null,
    });
  }
  return statement;
}
