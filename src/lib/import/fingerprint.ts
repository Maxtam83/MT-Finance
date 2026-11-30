import "server-only";
import { hashImportId } from "@/lib/crypto";
import type { StatementSource } from "@/lib/import/constants";
import type { ImportLine } from "@/lib/import/types";

/*
 * Empreintes d'import, calculées par le serveur. Leur composition est figée : la
 * changer ferait réimporter tout l'historique en double.
 */

/** Valeurs qui identifient une ligne, avant de numéroter les lignes identiques. */
function lineKey(source: StatementSource, line: ImportLine): unknown[] {
  if (line.bankId !== null) return [source, "bank-id", line.bankId];
  // Revolut : le solde après l'opération distingue deux opérations semblables.
  if (line.stamp !== null) {
    const { completedAt, balance } = line.stamp;
    return [source, "stamp", completedAt, line.amount, line.label, balance];
  }
  // Le solde de BoursoBank, donné en fin de journée, peut encore changer : il est exclu.
  return [source, "line", line.date, line.amount, line.label];
}

/**
 * Une empreinte par ligne. Deux lignes strictement identiques sont deux
 * opérations réelles : leur rang les distingue, et un nouvel import des mêmes
 * lignes retrouve les mêmes empreintes. Cela suppose qu'un relevé ne coupe pas
 * une journée.
 */
export function computeImportHashes(
  accountId: string,
  source: StatementSource,
  lines: readonly ImportLine[],
): string[] {
  const ranks = new Map<string, number>();
  return lines.map((line) => {
    const key = JSON.stringify(lineKey(source, line));
    const rank = (ranks.get(key) ?? 0) + 1;
    ranks.set(key, rank);
    return hashImportId(accountId, JSON.stringify([key, rank]));
  });
}
