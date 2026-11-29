import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { tryDecrypt } from "@/lib/crypto";
import { readAccountName } from "@/lib/joint-accounts/queries";
import { prisma } from "@/lib/prisma";
import { normalizeForMatch } from "@/lib/rules/matching";
import {
  ACCOUNT_CONTEXT_SELECT,
  allowedTagFilter,
  memberAccounts,
  toAccountContext,
} from "@/lib/transactions/access";
import type { AccountContext } from "@/lib/transactions/access";
import { BALANCE_STATUSES } from "@/lib/transactions/constants";
import type { HistoryFilters } from "@/lib/validations/transaction";

/** Lignes déchiffrées à la fois pendant une recherche, pour borner la mémoire. */
export const SEARCH_BATCH_SIZE = 500;
const UNREADABLE_LABEL = "Libellé illisible";
const DAY_IN_MS = 86_400_000;

export interface TagOption {
  id: string;
  name: string;
  color: string;
}

/** Compte proposé à la saisie, avec les tags qu'on peut y poser. */
export interface EntryAccount {
  id: string;
  name: string;
  tags: TagOption[];
}

export interface AccountOverview {
  id: string;
  name: string;
  type: string;
  isActive: boolean;
  /** En centimes. */
  balance: number;
  initialBalance: number;
  initialBalanceDate: Date;
  /** Saisies en attente d'un relevé bancaire. */
  pendingCount: number;
  /** Tags proposés à la modification d'une opération. */
  tagChoices: TagOption[];
  /** Tags présents dans l'historique, proposés au filtre. */
  usedTags: TagOption[];
}

export interface TransactionView {
  id: string;
  /** Libellé bancaire ou saisi à l'origine ; jamais modifiable. */
  rawLabel: string;
  /** Libellé de substitution ; affiché en titre quand il existe. */
  customLabel: string | null;
  /** En centimes, signé. */
  amount: number;
  date: Date;
  type: string;
  status: string;
  tag: TagOption | null;
  isImported: boolean;
  isHidden: boolean;
  /** Faux avant la date de départ : l'opération n'entre pas dans le solde. */
  isCounted: boolean;
  /** Autre côté d'un virement ; son compte n'est nommé que si on y a accès. */
  transfer: { accountName: string | null; canChange: boolean } | null;
  /** Repère de la version affichée, renvoyé à la modification. */
  version: string;
}

export interface HistoryPage {
  rows: TransactionView[];
  hasMore: boolean;
}

const TAG_SELECT = { id: true, name: true, color: true } satisfies Prisma.TagSelect;

/** Tags désignés par le filtre, triés selon le français. */
async function listTagOptions(where: Prisma.TagWhereInput): Promise<TagOption[]> {
  const tags = await prisma.tag.findMany({ where, select: TAG_SELECT });
  return tags.sort((first, second) => first.name.localeCompare(second.name, "fr"));
}

/** Tags que la personne peut poser sur ce compte. */
function listAllowedTags(userId: string, account: AccountContext): Promise<TagOption[]> {
  return listTagOptions(allowedTagFilter(userId, account));
}

/** Comptes actifs où la personne peut saisir une opération. */
export async function listEntryAccounts(userId: string): Promise<EntryAccount[]> {
  const accounts = await prisma.account.findMany({
    where: { isActive: true, ...memberAccounts(userId) },
    orderBy: { createdAt: "asc" },
    select: ACCOUNT_CONTEXT_SELECT,
  });
  return Promise.all(
    accounts.map(toAccountContext).map(async (account) => ({
      id: account.id,
      name: account.name,
      tags: await listAllowedTags(userId, account),
    })),
  );
}

/** Début du jour (minuit UTC) d'une date. */
function startOfDay(date: Date): Date {
  return new Date(`${date.toISOString().slice(0, 10)}T00:00:00Z`);
}

/** En-tête de l'historique d'un compte ; `null` si la personne n'en est pas membre. */
export async function getAccountOverview(
  userId: string,
  accountId: string,
): Promise<AccountOverview | null> {
  const account = await prisma.account.findFirst({
    where: { id: accountId, ...memberAccounts(userId) },
    select: {
      ...ACCOUNT_CONTEXT_SELECT,
      type: true,
      initialBalance: true,
      initialBalanceDate: true,
    },
  });
  if (!account) return null;
  const context = toAccountContext(account);

  const [sum, pendingCount, tagChoices, usedTags] = await Promise.all([
    prisma.transaction.aggregate({
      where: {
        accountId,
        hiddenAt: null,
        status: { in: BALANCE_STATUSES },
        date: { gte: startOfDay(account.initialBalanceDate) },
      },
      _sum: { amount: true },
    }),
    prisma.transaction.count({ where: { accountId, hiddenAt: null, status: "MANUAL" } }),
    listAllowedTags(userId, context),
    listTagOptions({ transactions: { some: { accountId } } }),
  ]);

  return {
    id: context.id,
    name: context.name,
    isActive: context.isActive,
    type: account.type,
    initialBalance: account.initialBalance,
    initialBalanceDate: account.initialBalanceDate,
    balance: account.initialBalance + (sum._sum.amount ?? 0),
    pendingCount,
    tagChoices,
    usedTags,
  };
}

const ROW_SELECT = {
  id: true,
  rawLabel: true,
  customLabel: true,
  amount: true,
  date: true,
  type: true,
  status: true,
  importHash: true,
  hiddenAt: true,
  transferId: true,
  updatedAt: true,
  tag: { select: TAG_SELECT },
} satisfies Prisma.TransactionSelect;

type StoredRow = Prisma.TransactionGetPayload<{ select: typeof ROW_SELECT }>;

/** Critères que la base sait appliquer ; les libellés, chiffrés, n'en font pas partie. */
function historyFilter(
  userId: string,
  { accountId, from, to, tagId, status }: HistoryFilters,
): Prisma.TransactionWhereInput {
  return {
    accountId,
    account: memberAccounts(userId),
    hiddenAt: status === "hidden" ? { not: null } : null,
    ...(status === "manual" ? { status: "MANUAL" } : {}),
    ...(status === "transfers" ? { type: "INTERNAL_TRANSFER" } : {}),
    ...(tagId === null ? {} : { tagId }),
    date: {
      ...(from === null ? {} : { gte: from }),
      // La borne de fin comprend toute la journée.
      ...(to === null ? {} : { lt: new Date(to.getTime() + DAY_IN_MS) }),
    },
  };
}

/** Indique si l'un des libellés, une fois déchiffré, contient le texte cherché. */
function contains(row: StoredRow, needle: string): boolean {
  return [row.rawLabel, row.customLabel].some((stored) => {
    const text = stored === null ? null : tryDecrypt(stored);
    return text !== null && normalizeForMatch(text).includes(needle);
  });
}

/** Lignes correspondant aux filtres, une de plus que demandé pour savoir s'il en reste. */
async function readRows(
  where: Prisma.TransactionWhereInput,
  search: string,
  limit: number,
): Promise<StoredRow[]> {
  const query = {
    where,
    select: ROW_SELECT,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
  } satisfies Prisma.TransactionFindManyArgs;
  const needle = normalizeForMatch(search);
  if (needle === "") return prisma.transaction.findMany({ ...query, take: limit + 1 });

  // Les libellés sont chiffrés : la recherche se fait sur le serveur, après déchiffrement.
  const matches: StoredRow[] = [];
  let cursor: string | undefined;
  for (;;) {
    const batch: StoredRow[] = await prisma.transaction.findMany({
      ...query,
      take: SEARCH_BATCH_SIZE,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    matches.push(...batch.filter((row) => contains(row, needle)));
    if (matches.length > limit || batch.length < SEARCH_BATCH_SIZE) {
      return matches.slice(0, limit + 1);
    }
    cursor = batch[batch.length - 1]!.id;
  }
}

/** Retrouve, pour chaque ligne affichée, l'autre côté de son virement. */
async function readCounterparts(userId: string, rows: readonly StoredRow[]) {
  const transferIds = rows.flatMap((row) => (row.transferId ? [row.transferId] : []));
  const sides = await prisma.transaction.findMany({
    where: { transferId: { in: transferIds } },
    select: {
      id: true,
      transferId: true,
      account: {
        select: { name: true, isActive: true, members: { where: { userId }, select: { id: true } } },
      },
    },
  });

  return (row: StoredRow): TransactionView["transfer"] => {
    const other = sides.find((side) => side.transferId === row.transferId && side.id !== row.id);
    if (!other) return null;
    const isMember = other.account.members.length > 0;
    return {
      accountName: isMember ? readAccountName(other.account.name) : null,
      canChange: isMember && other.account.isActive,
    };
  };
}

/** Historique d'un compte, du plus récent au plus ancien ; `null` sans en être membre. */
export async function listHistory(
  userId: string,
  filters: HistoryFilters,
): Promise<HistoryPage | null> {
  const account = await prisma.account.findFirst({
    where: { id: filters.accountId, ...memberAccounts(userId) },
    select: { initialBalanceDate: true },
  });
  if (!account) return null;

  const stored = await readRows(historyFilter(userId, filters), filters.search, filters.limit);
  const shown = stored.slice(0, filters.limit);
  const counterpartOf = await readCounterparts(userId, shown);
  const countedFrom = startOfDay(account.initialBalanceDate);

  return {
    hasMore: stored.length > shown.length,
    rows: shown.map((row) => ({
      id: row.id,
      rawLabel: tryDecrypt(row.rawLabel) ?? UNREADABLE_LABEL,
      customLabel: row.customLabel === null ? null : tryDecrypt(row.customLabel),
      amount: row.amount,
      date: row.date,
      type: row.type,
      status: row.status,
      tag: row.tag,
      isImported: row.importHash !== null,
      isHidden: row.hiddenAt !== null,
      isCounted: row.date >= countedFrom,
      transfer: counterpartOf(row),
      version: row.updatedAt.toISOString(),
    })),
  };
}
