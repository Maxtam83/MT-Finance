/** Règles des comptes, utilisables côté client et serveur. */

export const ACCOUNT_TYPES = ["CHECKING", "PRO", "SAVINGS", "PEA", "PEE", "CRYPTO"] as const;

export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** Comptes liquides : leur courbe de solde part du solde initial, qui est obligatoire. */
export const LIQUID_ACCOUNT_TYPES: readonly AccountType[] = ["CHECKING", "PRO", "SAVINGS"];

export const ACCOUNT_SCOPES = ["PERSONAL", "PRO"] as const;

export type AccountScope = (typeof ACCOUNT_SCOPES)[number];

export const ACCOUNT_NAME_MAX_LENGTH = 80;

/** Date de départ la plus ancienne acceptée. */
export const MIN_START_DATE = "1970-01-01";
