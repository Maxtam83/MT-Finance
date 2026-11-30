/** Règles des opérations, utilisables côté client et serveur. */

export const TRANSACTION_TYPES = ["EXPENSE", "INCOME", "INTERNAL_TRANSFER"] as const;

export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  EXPENSE: "Dépense",
  INCOME: "Revenu / Entrée",
  INTERNAL_TRANSFER: "Virement interne",
};

/** Statuts comptés dans le solde. */
export const BALANCE_STATUSES = ["CONFIRMED", "RECONCILED", "MANUAL"];

export const TRANSACTION_LABEL_MAX_LENGTH = 200;

/** `delete` efface ; `hide` garde la trace d'import et sort l'opération du solde. */
export const REMOVAL_MODES = ["delete", "hide"] as const;

export type RemovalMode = (typeof REMOVAL_MODES)[number];

export const HISTORY_STATUSES = ["all", "manual", "transfers", "hidden"] as const;

export type HistoryStatus = (typeof HISTORY_STATUSES)[number];

export const HISTORY_STATUS_LABELS: Record<HistoryStatus, string> = {
  all: "Toutes",
  manual: "Saisies manuelles non rapprochées",
  transfers: "Virements internes",
  hidden: "Masquées",
};

/** Lignes affichées d'abord, puis ajoutées à chaque « Afficher plus ». */
export const HISTORY_PAGE_SIZE = 50;
export const HISTORY_MAX_ROWS = 5000;
