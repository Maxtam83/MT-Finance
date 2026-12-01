import type { Metadata } from "next";
import { PendingRequestsNotice } from "@/components/molecules/pending-requests-notice";
import { Dashboard } from "@/components/organisms/dashboard";
import { NewTransactionButton } from "@/components/organisms/new-transaction";
import { PageTemplate } from "@/components/templates/page-template";
import { requireAuth } from "@/lib/auth/guards";
import { getDashboardData } from "@/lib/dashboard/queries";
import { todayIsoDay } from "@/lib/format";
import { countReceivedRequests } from "@/lib/joint-accounts/queries";
import { listEntryAccounts } from "@/lib/transactions/queries";

export const metadata: Metadata = { title: "Dashboard" };

/** Page d'accueil : tableau de bord des flux, saisie et demandes en attente. */
export default async function DashboardPage() {
  const { user } = await requireAuth();
  const [requestCount, entryAccounts, data] = await Promise.all([
    countReceivedRequests(user.email),
    listEntryAccounts(user.id),
    getDashboardData(user.id),
  ]);
  const today = todayIsoDay();

  return (
    <PageTemplate
      title="Dashboard"
      description="Les flux et le solde de vos comptes courants, professionnels et d'épargne."
    >
      <div className="flex flex-col gap-4">
        <PendingRequestsNotice count={requestCount} />
        <NewTransactionButton accounts={entryAccounts} today={today} />
        <Dashboard data={data} today={today} />
      </div>
    </PageTemplate>
  );
}
