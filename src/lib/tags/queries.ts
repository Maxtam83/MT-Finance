import "server-only";
import { prisma } from "@/lib/prisma";

export interface TagSummary {
  id: string;
  name: string;
  color: string;
  nature: string;
  /** Usages annoncés avant une suppression. */
  transactionCount: number;
  ruleCount: number;
}

/** Tags de la personne désignée, par ordre alphabétique. Ils lui sont privés. */
export async function listTags(userId: string): Promise<TagSummary[]> {
  const tags = await prisma.tag.findMany({
    where: { userId },
    select: {
      id: true,
      name: true,
      color: true,
      nature: true,
      // Les opérations masquées ne sont pas annoncées comme des usages.
      _count: { select: { transactions: { where: { hiddenAt: null } }, rules: true } },
    },
  });

  return tags
    .map(({ _count, ...tag }) => ({
      ...tag,
      transactionCount: _count.transactions,
      ruleCount: _count.rules,
    }))
    // SQLite classerait « Épargne » après « Zoo » : le tri suit le français.
    .sort((first, second) => first.name.localeCompare(second.name, "fr"));
}
