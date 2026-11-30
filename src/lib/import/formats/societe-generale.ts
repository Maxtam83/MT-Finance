import type { CsvRow } from "@/lib/import/csv";
import {
  cleanLabel,
  plausiblePurchaseDate,
  readAmount,
  readDate,
  required,
  toIsoDay,
} from "@/lib/import/fields";
import type { ParsedStatement } from "@/lib/import/types";
import { normalizeForMatch } from "@/lib/rules/matching";

/*
 * Export CSV de la Société Générale. Une première ligne (numéro de compte,
 * période, nombre d'opérations, solde) précède le tableau : elle ne quitte pas le
 * navigateur. Chaque opération a deux libellés, un tronqué et un détaillé.
 */

/** Lignes parmi lesquelles le tableau doit commencer. */
const MAX_PREAMBLE_ROWS = 5;

/** Titres des colonnes, sans accents ni majuscules ; l'apostrophe peut être droite ou courbe. */
const HEADER = [
  /^date de l.operation$/,
  /^libelle$/,
  /^detail de l.ecriture$/,
  /^montant de l.operation$/,
  /^devise$/,
];

/**
 * « CARTE X0000 24/03 … » : le jour et le mois de l'achat, sans l'année. Un
 * remboursement (« CARTE X0000 REMBT 20/03 … ») ne correspond pas : sa date est
 * celle de l'achat remboursé, et non la sienne.
 */
const CARD_PURCHASE = /^CARTE X\d{4} (\d{2})\/(\d{2})(?: |$)/;

/** Rang de la ligne de titres du tableau, ou -1. */
export function findSocieteGeneraleHeader(rows: readonly CsvRow[]): number {
  return rows
    .slice(0, MAX_PREAMBLE_ROWS)
    .findIndex(({ cells }) =>
      HEADER.every((title, index) => title.test(normalizeForMatch(cells[index] ?? ""))),
    );
}

/** Jour de l'achat par carte, dont l'année se déduit de la date bancaire. */
function findCardDate(label: string, bankDate: string): string | null {
  const match = CARD_PURCHASE.exec(label);
  if (!match) return null;
  const [, day, month] = match;
  const year = Number(bankDate.slice(0, 4));
  const sameYear = toIsoDay(String(year), month!, day!);
  // Un achat de décembre comptabilisé en janvier date de l'année précédente.
  const purchase =
    sameYear !== null && sameYear <= bankDate
      ? sameYear
      : toIsoDay(String(year - 1), month!, day!);
  return purchase === null ? null : plausiblePurchaseDate(purchase, bankDate);
}

/**
 * La première ligne annonce le nombre d'opérations, en quatrième position. Un
 * écart signale un fichier incomplet ou retouché, sans bloquer l'import.
 */
function checkCount(preamble: readonly CsvRow[], found: number): string[] {
  const declared = preamble[0]?.cells[3]?.trim() ?? "";
  if (!/^\d+$/.test(declared) || Number(declared) === found) return [];
  return [
    `Opérations annoncées par le relevé : ${declared}, trouvées : ${found}. Vérifiez que le fichier est complet avant de valider.`,
  ];
}

/** Lit les opérations qui suivent la ligne de titres, pour un compte dans la devise donnée. */
export function parseSocieteGenerale(
  rows: readonly CsvRow[],
  headerIndex: number,
  currency: string,
): ParsedStatement {
  const operations = rows.slice(headerIndex + 1);
  const statement: ParsedStatement = {
    source: "SG_CSV",
    lines: [],
    skipped: [],
    warnings: checkCount(rows.slice(0, headerIndex), operations.length),
  };

  for (const { line, cells } of operations) {
    const [day = "", short = "", detail = "", value = "", unit = ""] = cells;
    const where = `Ligne ${line}`;
    const date = required(readDate(day.trim()), where, "date");
    // Le détail est complet ; le libellé court ne sert que s'il manque.
    const label = cleanLabel(detail.trim() === "" ? short : detail);
    const amount = required(readAmount(value), where, "montant");

    if (unit.trim().toUpperCase() !== currency.toUpperCase()) {
      statement.skipped.push({ reason: "OTHER_CURRENCY", date, label, amount });
    } else if (amount === 0) {
      statement.skipped.push({ reason: "ZERO_AMOUNT", date, label, amount });
    } else {
      statement.lines.push({
        date,
        purchaseDate: findCardDate(label, date),
        amount,
        label,
        bankId: null,
        stamp: null,
      });
    }
  }
  return statement;
}
