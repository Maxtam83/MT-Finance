import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AccountSharingInfo } from "@/components/molecules/account-sharing-info";
import { AccountBalanceCard } from "@/components/organisms/account-balance-card";
import { NewTransactionButton } from "@/components/organisms/new-transaction";
import { TransactionHistory } from "@/components/organisms/transaction-history";
import { PageTemplate } from "@/components/templates/page-template";
import { getAccountScopeLabel, getAccountTypeLabel } from "@/lib/accounts/labels";
import { requireAuth } from "@/lib/auth/guards";
import { todayIsoDay } from "@/lib/format";
import { listAccountSummaries } from "@/lib/joint-accounts/queries";
import { HISTORY_PAGE_SIZE } from "@/lib/transactions/constants";
import { getAccountOverview, listEntryAccounts, listHistory } from "@/lib/transactions/queries";
import { idSchema } from "@/lib/validations/id";

// Le nom du compte est chiffré : il n'est pas repris dans le titre de l'onglet,
// qui resterait dans l'historique du navigateur.
export const metadata: Metadata = { title: "Historique du compte" };

/** Historique détaillé d'un compte, réservé à ses membres. */
export default async function AccountHistoryPage({
  params,
}: Readonly<{ params: Promise<{ accountId: string }> }>) {
  const { user } = await requireAuth();
  const parsed = idSchema.safeParse((await params).accountId);
  if (!parsed.success) notFound();
  const accountId = parsed.data;

  // Un compte inexistant et celui d'une autre personne donnent la même réponse.
  const account = await getAccountOverview(user.id, accountId);
  if (!account) notFound();
  const [history, entryAccounts, summaries] = await Promise.all([
    listHistory(user.id, {
      accountId,
      from: null,
      to: null,
      tagId: null,
      status: "all",
      search: "",
      limit: HISTORY_PAGE_SIZE,
    }),
    listEntryAccounts(user.id),
    listAccountSummaries(user.id),
  ]);
  const summary = summaries.find((candidate) => candidate.id === account.id);
  // L'accès a pu être retiré entre les deux lectures.
  if (!history || !summary) notFound();
  const today = todayIsoDay();
  const description = `${getAccountTypeLabel(account.type)} · Périmètre ${getAccountScopeLabel(summary.scope).toLowerCase()}`;

  return (
    <PageTemplate title={account.name} description={description}>
      <div className="flex flex-col gap-6">
        <Link
          href="/comptes"
          className="-mt-4 inline-flex items-center gap-1.5 self-start text-sm font-medium text-brand"
        >
          <ArrowLeft aria-hidden className="size-4" />
          Tous les comptes
        </Link>
        <AccountBalanceCard account={account} />
        <AccountSharingInfo account={summary} />
        {account.isActive ? (
          <NewTransactionButton
            accounts={entryAccounts}
            today={today}
            defaultAccountId={account.id}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            Ce compte est archivé : son historique se consulte sans pouvoir être modifié.
          </p>
        )}
        <TransactionHistory
          // Changer de compte repart de filtres vides.
          key={account.id}
          accountId={account.id}
          initial={history}
          tagChoices={account.tagChoices}
          usedTags={account.usedTags}
          today={today}
          isWritable={account.isActive}
        />
      </div>
    </PageTemplate>
  );
}
