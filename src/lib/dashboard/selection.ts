import type { DashboardAccount } from "@/lib/dashboard/types";

/*
 * Choix des comptes et des tags. Ce sont les éléments décochés qui sont retenus :
 * un compte ou un tag créé ensuite est coché d'office, et aucune dépense ne
 * disparaît par oubli.
 */

/** Clé de la case « Non catégorisé » ; aucun identifiant de tag ne vaut cela. */
export const UNCATEGORIZED_KEY = "uncategorized";
export const UNCATEGORIZED_LABEL = "Non catégorisé";

export const SCOPE_CHOICES = ["all", "PERSONAL", "PRO"] as const;

export type ScopeChoice = (typeof SCOPE_CHOICES)[number];

export const SCOPE_CHOICE_LABELS: Record<ScopeChoice, { short: string; long: string }> = {
  all: { short: "Tout", long: "Tout" },
  PERSONAL: { short: "Perso", long: "Perso uniquement" },
  PRO: { short: "Pro", long: "Pro uniquement" },
};

/** Clé de filtre d'un mouvement, avec ou sans tag. */
export function tagKey(tagId: string | null): string {
  return tagId ?? UNCATEGORIZED_KEY;
}

/** Ajoute l'élément à la liste, ou l'en retire s'il y est déjà. */
export function toggleKey(keys: readonly string[], key: string): string[] {
  return keys.includes(key) ? keys.filter((candidate) => candidate !== key) : [...keys, key];
}

/** Comptes à décocher pour ne garder que le périmètre demandé. */
export function excludedForScope(
  accounts: readonly DashboardAccount[],
  scope: ScopeChoice,
): string[] {
  if (scope === "all") return [];
  return accounts.filter((account) => account.scope !== scope).map((account) => account.id);
}

/**
 * Position de la bascule d'après les cases cochées ; `null` si elles ne
 * correspondent à aucune. La position choisie l'emporte quand plusieurs
 * conviennent, par exemple si tous les comptes sont personnels.
 */
export function matchScope(
  accounts: readonly DashboardAccount[],
  excludedAccountIds: readonly string[],
  preferred: ScopeChoice,
): ScopeChoice | null {
  const excluded = new Set(excludedAccountIds);
  /** Indique si les comptes décochés sont exactement ceux hors de ce périmètre. */
  const matches = (scope: ScopeChoice) => {
    const expected = new Set(excludedForScope(accounts, scope));
    return accounts.every((account) => excluded.has(account.id) === expected.has(account.id));
  };
  return [preferred, ...SCOPE_CHOICES].find(matches) ?? null;
}
