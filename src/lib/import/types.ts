import type { SkipReason, StatementSource } from "@/lib/import/constants";

/*
 * Forme commune à tous les relevés. Le fichier est lu dans le navigateur : seules
 * ces valeurs partent vers le serveur, jamais le fichier ni ses en-têtes.
 */

export interface ImportLine {
  /** Date bancaire de l'opération, au format AAAA-MM-JJ. */
  date: string;
  /** Jour de l'achat, quand le relevé le donne. */
  purchaseDate: string | null;
  /** En centimes, signé, frais compris. */
  amount: number;
  label: string;
  /** Identifiant attribué par la banque (`FITID` en OFX). */
  bankId: string | null;
  /** Horodatage et solde qui distinguent une ligne Revolut. */
  stamp: { completedAt: string; balance: number | null } | null;
}

/** Ligne du fichier volontairement laissée de côté. */
export interface SkippedLine {
  reason: SkipReason;
  date: string | null;
  label: string;
  /** En centimes ; `null` si le relevé ne le donne pas. */
  amount: number | null;
}

export interface ParsedStatement {
  source: StatementSource;
  lines: ImportLine[];
  skipped: SkippedLine[];
  /** Points à vérifier avant de valider. */
  warnings: string[];
}

/** Relevé illisible ; son message est destiné à la personne qui importe. */
export class StatementError extends Error {}
