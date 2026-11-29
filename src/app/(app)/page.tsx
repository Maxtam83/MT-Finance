import type { Metadata } from "next";
import { PendingRequestsNotice } from "@/components/molecules/pending-requests-notice";
import { PageTemplate } from "@/components/templates/page-template";
import { requireAuth } from "@/lib/auth/guards";
import { countReceivedRequests } from "@/lib/joint-accounts/queries";

export const metadata: Metadata = { title: "Dashboard" };

/** Page d'accueil : signale les demandes en attente. */
export default async function DashboardPage() {
  const { user } = await requireAuth();
  const requestCount = await countReceivedRequests(user.email);

  return (
    <PageTemplate title="Dashboard" description="La vue d'ensemble arrivera dans un prochain lot.">
      <PendingRequestsNotice count={requestCount} />
    </PageTemplate>
  );
}
