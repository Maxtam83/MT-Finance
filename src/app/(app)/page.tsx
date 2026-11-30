import type { Metadata } from "next";
import { PendingRequestsNotice } from "@/components/molecules/pending-requests-notice";
import { NewTransactionButton } from "@/components/organisms/new-transaction";
import { PageTemplate } from "@/components/templates/page-template";
import { requireAuth } from "@/lib/auth/guards";
import { todayIsoDay } from "@/lib/format";
import { countReceivedRequests } from "@/lib/joint-accounts/queries";
import { listEntryAccounts } from "@/lib/transactions/queries";

export const metadata: Metadata = { title: "Dashboard" };

/** Page d'accueil : saisie d'une opération et demandes en attente. */
export default async function DashboardPage() {
  const { user } = await requireAuth();
  const [requestCount, entryAccounts] = await Promise.all([
    countReceivedRequests(user.email),
    listEntryAccounts(user.id),
  ]);

  return (
    <PageTemplate title="Dashboard" description="La vue d'ensemble arrivera dans un prochain lot.">
      <div className="flex flex-col gap-4">
        <PendingRequestsNotice count={requestCount} />
        <NewTransactionButton accounts={entryAccounts} today={todayIsoDay()} />
      </div>
    </PageTemplate>
  );
}
