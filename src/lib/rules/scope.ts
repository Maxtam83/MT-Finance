import "server-only";
import type { Prisma } from "@/generated/prisma/client";

/** Ordre d'application : la première règle l'emporte ; les égalités restent stables. */
export const RULE_ORDER: Prisma.RuleOrderByWithRelationInput[] = [
  { priority: "asc" },
  { createdAt: "asc" },
  { id: "asc" },
];

/**
 * Comptes sur lesquels les règles d'une personne s'appliquent : ceux qu'elle
 * possède sans référent désigné, et les comptes joints dont elle est le référent.
 * Sur un compte joint, les règles de l'autre personne restent sans effet : elles
 * poseraient des tags privés sur un historique partagé.
 */
export function ruleAccountsFilter(userId: string): Prisma.AccountWhereInput {
  return {
    OR: [
      { tagOwnerId: userId, members: { some: { userId } } },
      { tagOwnerId: null, members: { some: { userId, role: "OWNER" } } },
    ],
  };
}
