/** Règles de l'import, utilisables côté client et serveur. */

export const STATEMENT_SOURCES = [
  "BOURSOBANK_CSV",
  "LBP_CSV",
  "REVOLUT_CSV",
  "SG_CSV",
  "OFX",
] as const;

export type StatementSource = (typeof STATEMENT_SOURCES)[number];

export const STATEMENT_SOURCE_LABELS: Record<StatementSource, string> = {
  BOURSOBANK_CSV: "BoursoBank (CSV)",
  LBP_CSV: "La Banque Postale (CSV)",
  REVOLUT_CSV: "Revolut (CSV)",
  SG_CSV: "Société Générale (CSV)",
  OFX: "OFX / QFX",
};

/** Extensions proposées au choix du fichier. */
export const ACCEPTED_EXTENSIONS = [".csv", ".ofx", ".qfx"] as const;

/** Un relevé de quelques milliers de lignes reste bien en dessous. */
export const MAX_FILE_BYTES = 3 * 1024 * 1024;
/**
 * Lignes envoyées au serveur en une fois : au-delà, le relevé se découpe par
 * période. La limite tient dans la taille acceptée par les Server Actions
 * (`next.config.ts`) et dans la durée d'une écriture en base.
 */
export const MAX_IMPORT_LINES = 2000;
export const MAX_IMPORT_LABEL_LENGTH = 300;
export const MAX_BANK_ID_LENGTH = 255;

/** Écart accepté entre une saisie manuelle et la ligne de relevé, en jours. */
export const MATCH_WINDOW_DAYS = 3;

/** Écart maximal entre un achat et sa comptabilisation par la banque, en jours. */
export const MAX_PURCHASE_DELAY_DAYS = 31;
/** Une date de valeur peut suivre de peu le jour de l'import (débit différé). */
export const MAX_FUTURE_DAYS = 31;

export const SKIP_REASONS = [
  "PENDING",
  "NOT_COMPLETED",
  "OTHER_CURRENCY",
  "OTHER_PRODUCT",
  "ZERO_AMOUNT",
] as const;

export type SkipReason = (typeof SKIP_REASONS)[number];

export const SKIP_REASON_LABELS: Record<SkipReason, string> = {
  PENDING: "Opération en cours : elle reviendra avec son libellé définitif",
  NOT_COMPLETED: "Opération non terminée (en attente, refusée ou annulée)",
  OTHER_CURRENCY: "Autre devise que celle du compte",
  OTHER_PRODUCT: "Autre produit du relevé (épargne)",
  ZERO_AMOUNT: "Montant nul",
};
