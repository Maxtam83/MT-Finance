import type { CsvRow } from "@/lib/import/csv";
import {
  cleanLabel,
  plausiblePurchaseDate,
  readAmount,
  readDate,
  required,
} from "@/lib/import/fields";
import type { ParsedStatement } from "@/lib/import/types";
import { normalizeForMatch } from "@/lib/rules/matching";

/*
 * Export CSV de Revolut, en français ou en anglais selon la langue de
 * l'application. Seules les opérations terminées sont gardées. Le montant importé
 * est le montant moins les frais.
 */

/** Titres possibles de chaque colonne, sans accents ni majuscules. */
const COLUMN_NAMES = {
  product: ["product", "produit"],
  startedAt: ["started date", "date de debut"],
  completedAt: ["completed date", "date de fin"],
  label: ["description"],
  amount: ["amount", "montant"],
  fee: ["fee", "frais"],
  currency: ["currency", "devise"],
  state: ["state", "etat"],
  balance: ["balance", "solde"],
} as const;

type Column = keyof typeof COLUMN_NAMES;

const COMPLETED_STATES = ["completed", "termine"];
const SAVINGS_PRODUCTS = ["savings", "epargne", "deposit", "depot"];

/** Place de chaque colonne, ou `null` si ce n'est pas un export Revolut. */
export function findRevolutColumns(header: CsvRow): Record<Column, number> | null {
  const titles = header.cells.map(normalizeForMatch);
  const found = Object.entries(COLUMN_NAMES).map(
    ([column, names]) =>
      [column, titles.findIndex((title) => (names as readonly string[]).includes(title))] as const,
  );
  return found.every(([, index]) => index >= 0)
    ? (Object.fromEntries(found) as Record<Column, number>)
    : null;
}

/** Valeurs d'une ligne, désignées par leur colonne. */
function readCells({ cells }: CsvRow, columns: Record<Column, number>) {
  return Object.fromEntries(
    Object.entries(columns).map(([column, index]) => [column, (cells[index] ?? "").trim()]),
  ) as Record<Column, string>;
}

/** Message affiché quand le solde ne confirme pas le calcul des frais. */
function describeFeeMismatch(count: number): string {
  return `Le solde du relevé ne confirme pas le calcul des frais sur ${count} ligne(s) : vérifiez leur montant avant de valider.`;
}

/** Lit les opérations d'un export Revolut pour un compte dans la devise donnée. */
export function parseRevolut(
  [, ...rows]: readonly CsvRow[],
  columns: Record<Column, number>,
  currency: string,
): ParsedStatement {
  const statement: ParsedStatement = {
    source: "REVOLUT_CSV",
    lines: [],
    skipped: [],
    warnings: [],
  };
  const records = rows.map((row) => ({ row, values: readCells(row, columns) }));
  const isSavings = (product: string) => SAVINGS_PRODUCTS.includes(normalizeForMatch(product));
  // Un relevé d'épargne seul s'importe ; mêlé au compte courant, il est écarté.
  const hasOtherProducts = records.some(({ values }) => !isSavings(values.product));
  // Dernier solde connu de chaque produit et devise, pour contrôler les frais.
  const balances = new Map<string, number | null>();
  let feeMismatches = 0;

  for (const { row, values } of records) {
    const label = cleanLabel(values.label);
    const gross = readAmount(values.amount);
    const completedDay = readDate(values.completedAt);
    const skip = (reason: ParsedStatement["skipped"][number]["reason"]) => {
      const date = completedDay ?? readDate(values.startedAt);
      statement.skipped.push({ reason, date, label, amount: gross });
    };

    if (!COMPLETED_STATES.includes(normalizeForMatch(values.state))) {
      skip("NOT_COMPLETED");
      continue;
    }
    if (values.currency.toUpperCase() !== currency.toUpperCase()) {
      skip("OTHER_CURRENCY");
      continue;
    }
    if (hasOtherProducts && isSavings(values.product)) {
      skip("OTHER_PRODUCT");
      continue;
    }

    const where = `Ligne ${row.line}`;
    const date = required(completedDay, where, "date");
    const fee = required(readAmount(values.fee || "0"), where, "montant des frais");
    const amount = required(gross, where, "montant") - fee;
    const balance =
      values.balance === "" ? null : required(readAmount(values.balance), where, "solde");

    const previous = balances.get(values.product) ?? null;
    if (fee !== 0 && previous !== null && balance !== null && previous + amount !== balance) {
      feeMismatches += 1;
    }
    balances.set(values.product, balance);

    if (amount === 0) {
      skip("ZERO_AMOUNT");
      continue;
    }
    const startedDay = readDate(values.startedAt);
    statement.lines.push({
      date,
      purchaseDate: startedDay === null ? null : plausiblePurchaseDate(startedDay, date),
      amount,
      label,
      bankId: null,
      stamp: { completedAt: values.completedAt, balance },
    });
  }

  if (feeMismatches > 0) statement.warnings.push(describeFeeMismatch(feeMismatches));
  return statement;
}
