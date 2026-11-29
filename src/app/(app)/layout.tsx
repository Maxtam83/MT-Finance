import type { ReactNode } from "react";
import { AppShell } from "@/components/templates/app-shell";
import { requireAuth } from "@/lib/auth/guards";
import { todayIsoDay } from "@/lib/format";
import { countReceivedRequests } from "@/lib/joint-accounts/queries";
import { listEntryAccounts } from "@/lib/transactions/queries";

/** Mise en page des pages protégées. */
export default async function AppLayout({ children }: Readonly<{ children: ReactNode }>) {
  const { user } = await requireAuth();
  // Recalculé au chargement de l'application et après chaque action sur une demande.
  const [pendingRequestCount, entryAccounts] = await Promise.all([
    countReceivedRequests(user.email),
    listEntryAccounts(user.id),
  ]);

  return (
    <AppShell
      isAdmin={user.role === "ADMIN"}
      email={user.email}
      pendingRequestCount={pendingRequestCount}
      entry={{ accounts: entryAccounts, today: todayIsoDay() }}
    >
      {children}
    </AppShell>
  );
}
