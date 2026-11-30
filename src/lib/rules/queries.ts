import "server-only";
import { tryDecrypt } from "@/lib/crypto";
import { readAccountName } from "@/lib/joint-accounts/queries";
import { prisma } from "@/lib/prisma";
import { RULE_ORDER, ruleAccountsFilter } from "@/lib/rules/scope";

/**
 * `inactive` : vise un compte joint dont une autre personne est le référent.
 * `empty` : n'a plus aucune action (tag supprimé, par exemple).
 * `unreadable` : non déchiffrable.
 */
export type RuleStatus = "active" | "inactive" | "empty" | "unreadable";

export interface RuleSummary {
  id: string;
  pattern: string | null;
  replacementLabel: string | null;
  accountId: string | null;
  /** Absent pour une règle globale, ou si le compte n'est plus accessible. */
  accountName: string | null;
  tag: { id: string; name: string; color: string } | null;
  isTransfer: boolean;
  status: RuleStatus;
}

/** Compte qu'une règle peut viser. */
export interface RuleAccount {
  id: string;
  name: string;
  isActive: boolean;
  isShared: boolean;
}

/** Comptes sur lesquels les règles de la personne s'appliquent. */
export async function listRuleAccounts(userId: string): Promise<RuleAccount[]> {
  const accounts = await prisma.account.findMany({
    where: ruleAccountsFilter(userId),
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, isActive: true, tagOwnerId: true },
  });

  return accounts.map(({ id, name, isActive, tagOwnerId }) => ({
    id,
    isActive,
    isShared: tagOwnerId !== null,
    name: readAccountName(name),
  }));
}

/** Règles de la personne, dans l'ordre où elles s'appliquent. */
export async function listRules(userId: string): Promise<RuleSummary[]> {
  const [rules, usableAccounts] = await Promise.all([
    prisma.rule.findMany({
      where: { userId },
      orderBy: RULE_ORDER,
      select: {
        id: true,
        pattern: true,
        replacementLabel: true,
        accountId: true,
        isTransfer: true,
        tag: { select: { id: true, name: true, color: true } },
        account: {
          // Le nom n'est déchiffré que si la personne est membre du compte.
          select: { name: true, members: { where: { userId }, select: { id: true } } },
        },
      },
    }),
    listRuleAccounts(userId),
  ]);
  const usableIds = new Set(usableAccounts.map((account) => account.id));

  return rules.map(({ id, accountId, account, tag, ...stored }) => {
    const pattern = tryDecrypt(stored.pattern);
    const replacementLabel =
      stored.replacementLabel === null ? null : tryDecrypt(stored.replacementLabel);

    /** Raison pour laquelle la règle agit, ou non. */
    const status = (): RuleStatus => {
      if (pattern === null) return "unreadable";
      if (accountId !== null && !usableIds.has(accountId)) return "inactive";
      const hasAction = tag !== null || replacementLabel !== null || stored.isTransfer;
      return hasAction ? "active" : "empty";
    };

    return {
      id,
      pattern,
      replacementLabel,
      accountId,
      accountName: account && account.members.length > 0 ? readAccountName(account.name) : null,
      tag,
      isTransfer: stored.isTransfer,
      status: status(),
    };
  });
}
