import type { AccountScope } from "@/lib/accounts/constants";

const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  CHECKING: "Compte courant",
  PRO: "Compte professionnel",
  SAVINGS: "Épargne",
  PEA: "PEA",
  PEE: "PEE",
  CRYPTO: "Cryptoactifs",
};

/** Formes courtes, là où la place manque. Les autres types tiennent tels quels. */
const SHORT_TYPE_LABELS: Record<string, string> = {
  CHECKING: "Courant",
  PRO: "Pro",
  CRYPTO: "Crypto",
};

/** Libellé court d'un type de compte, pour les petits écrans. */
export function getShortAccountTypeLabel(type: string): string {
  return Object.hasOwn(SHORT_TYPE_LABELS, type)
    ? (SHORT_TYPE_LABELS[type] as string)
    : getAccountTypeLabel(type);
}

export const ACCOUNT_SCOPE_LABELS: Record<AccountScope, string> = {
  PERSONAL: "Personnel",
  PRO: "Professionnel",
};

/** Libellé français d'un périmètre. */
export function getAccountScopeLabel(scope: string): string {
  return scope === "PRO" ? ACCOUNT_SCOPE_LABELS.PRO : ACCOUNT_SCOPE_LABELS.PERSONAL;
}

/** Libellé français d'un type de compte ; la valeur brute s'il est inconnu. */
export function getAccountTypeLabel(type: string): string {
  return Object.hasOwn(ACCOUNT_TYPE_LABELS, type) ? (ACCOUNT_TYPE_LABELS[type] as string) : type;
}
