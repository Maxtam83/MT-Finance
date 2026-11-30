import "server-only";
import { signImportPlan, tryDecrypt } from "@/lib/crypto";
import { cleanLabel } from "@/lib/import/fields";
import { computeImportHashes } from "@/lib/import/fingerprint";
import type { ImportPreview, PreviewLine, PreviewManual, PreviewTag } from "@/lib/import/preview";
import { importableAccounts } from "@/lib/import/queries";
import { reconcile } from "@/lib/import/reconcile";
import type { Assignment } from "@/lib/import/reconcile";
import type { ImportLine } from "@/lib/import/types";
import { prisma } from "@/lib/prisma";
import { loadRuleMatcher } from "@/lib/rules/engine";
import type { Outcome } from "@/lib/rules/matching";
import { ACCOUNT_CONTEXT_SELECT, toAccountContext } from "@/lib/transactions/access";
import type { AccountContext } from "@/lib/transactions/access";
import { startOfDay } from "@/lib/transactions/balance";
import type { ImportRequest } from "@/lib/validations/import";

/*
 * Ce qu'un import ferait, sans rien écrire. Le même calcul sert au récapitulatif
 * et à la validation, qui le refait avant d'enregistrer.
 */

/** Empreintes cherchées par requête, sous la limite de variables de SQLite. */
const HASH_BATCH_SIZE = 500;
const UNREADABLE_LABEL = "Libellé illisible";

/** Ligne pas encore importée, avec ce que les règles du référent lui donnent. */
export interface FreshLine {
  index: number;
  line: ImportLine;
  hash: string;
  outcome: Outcome;
}

export interface ImportPlan extends Assignment {
  account: AccountContext;
  /** Jour de départ du solde du compte. */
  startDate: Date;
  fresh: FreshLine[];
  duplicates: number;
  manuals: Map<string, StoredManual>;
  digest: string;
}

/** Saisies manuelles du compte qu'un relevé peut encore confirmer. */
function readManuals(accountId: string) {
  return prisma.transaction.findMany({
    where: { accountId, status: "MANUAL", importHash: null, hiddenAt: null },
    orderBy: [{ date: "asc" }, { id: "asc" }],
    select: {
      id: true,
      amount: true,
      date: true,
      rawLabel: true,
      customLabel: true,
      tagId: true,
      updatedAt: true,
    },
  });
}

export type StoredManual = Awaited<ReturnType<typeof readManuals>>[number];

/** Empreintes déjà présentes sur le compte, opérations masquées comprises. */
async function findImported(accountId: string, hashes: readonly string[]): Promise<Set<string>> {
  const found = new Set<string>();
  for (let start = 0; start < hashes.length; start += HASH_BATCH_SIZE) {
    const rows = await prisma.transaction.findMany({
      where: { accountId, importHash: { in: hashes.slice(start, start + HASH_BATCH_SIZE) } },
      select: { importHash: true },
    });
    for (const row of rows) found.add(row.importHash!);
  }
  return found;
}

/** Libellés déchiffrés d'une saisie : celui qui est affiché en tête. */
function readLabels({ rawLabel, customLabel }: StoredManual): string[] {
  return [customLabel, rawLabel].flatMap((stored) => {
    const text = stored === null ? null : tryDecrypt(stored);
    return text === null ? [] : [text];
  });
}

/**
 * Prépare l'import : écarte les lignes déjà importées, rapproche les autres des
 * saisies manuelles et leur applique les règles. `null` si la personne ne peut
 * pas importer sur ce compte.
 */
export async function buildImportPlan(
  userId: string,
  { accountId, source, lines }: ImportRequest,
): Promise<ImportPlan | null> {
  const target = await prisma.account.findFirst({
    where: { id: accountId, ...importableAccounts(userId) },
    select: { ...ACCOUNT_CONTEXT_SELECT, initialBalanceDate: true },
  });
  if (!target) return null;
  const account = toAccountContext(target);

  // Même mise en forme que dans le navigateur, quelle que soit la provenance de l'envoi.
  const cleaned = lines.map((line) => ({ ...line, label: cleanLabel(line.label) }));
  const hashes = computeImportHashes(accountId, source, cleaned);
  const [imported, stored, match] = await Promise.all([
    findImported(accountId, hashes),
    readManuals(accountId),
    loadRuleMatcher(account.referentId, accountId),
  ]);

  const fresh = cleaned.flatMap((line, index): FreshLine[] => {
    const hash = hashes[index]!;
    return imported.has(hash) ? [] : [{ index, line, hash, outcome: match(line.label) }];
  });
  const { merges, conflicts } = reconcile(
    fresh.map(({ index, line }) => ({
      index,
      amount: line.amount,
      day: line.purchaseDate ?? line.date,
      label: line.label,
    })),
    stored.map((manual) => ({
      id: manual.id,
      amount: manual.amount,
      day: manual.date.toISOString().slice(0, 10),
      labels: readLabels(manual),
    })),
  );
  const manuals = new Map(stored.map((manual) => [manual.id, manual]));
  const duplicates = lines.length - fresh.length;

  // Tout ce que le récapitulatif montre : un changement impose de le revoir.
  const digest = signImportPlan(
    accountId,
    JSON.stringify([
      account.referentId,
      duplicates,
      fresh.map(({ index, hash, outcome }) => [
        index,
        hash,
        outcome,
        merges.get(index) ?? null,
        conflicts.get(index) ?? null,
      ]),
      // Le tag est repris à part : sa suppression ne change pas `updatedAt`.
      [...merges.values(), ...[...conflicts.values()].flat()].map((id) => {
        const { updatedAt, tagId } = manuals.get(id)!;
        return [id, updatedAt, tagId];
      }),
    ]),
  );

  const startDate = target.initialBalanceDate;
  return { account, startDate, fresh, duplicates, manuals, merges, conflicts, digest };
}

/** Présentation du plan, sans empreinte ni valeur chiffrée. */
export async function toPreview(userId: string, plan: ImportPlan): Promise<ImportPreview> {
  const { account, fresh, manuals, merges, conflicts } = plan;
  // L'autre membre d'un compte joint ne doit pas pouvoir essayer les règles du
  // référent sans rien écrire : leur effet n'est pas montré avant validation.
  const areRulesHidden = account.referentId !== userId;

  const tags = await prisma.tag.findMany({
    where: { userId: account.referentId },
    select: { id: true, name: true, color: true },
  });
  /** Nom et couleur d'un tag du référent. */
  const tagOf = (tagId: string | null): PreviewTag | null => {
    const tag = tags.find((candidate) => candidate.id === tagId);
    return tag ? { name: tag.name, color: tag.color } : null;
  };

  const countedFrom = startOfDay(plan.startDate).toISOString().slice(0, 10);
  const views = new Map(
    fresh.map(({ index, line, outcome }): [number, PreviewLine] => [
      index,
      {
        index,
        date: line.date,
        purchaseDate: line.purchaseDate,
        label: line.label,
        amount: line.amount,
        customLabel: areRulesHidden ? null : outcome.label,
        tag: areRulesHidden ? null : tagOf(outcome.tagId),
        isTransfer: !areRulesHidden && outcome.isTransfer,
      },
    ]),
  );
  /** Saisie telle qu'elle apparaît aujourd'hui dans l'historique. */
  const manualView = (id: string): PreviewManual => {
    const manual = manuals.get(id)!;
    return {
      id,
      date: manual.date.toISOString().slice(0, 10),
      label: readLabels(manual)[0] ?? UNREADABLE_LABEL,
      tag: tagOf(manual.tagId),
    };
  };

  return {
    digest: plan.digest,
    accountName: account.name,
    duplicates: plan.duplicates,
    beforeStart: fresh.filter(({ line }) => line.date < countedFrom).length,
    areRulesHidden,
    additions: fresh
      .filter(({ index }) => !merges.has(index) && !conflicts.has(index))
      .map(({ index }) => views.get(index)!),
    merges: [...merges].map(([index, id]) => ({ line: views.get(index)!, manual: manualView(id) })),
    conflicts: [...conflicts].map(([index, ids]) => ({
      line: views.get(index)!,
      candidates: ids.map(manualView),
    })),
  };
}
