import Link from "next/link";
import { AccountMenu } from "@/components/organisms/account-menu";
import { getAccountTypeLabel, getShortAccountTypeLabel } from "@/lib/accounts/labels";
import type { AccountSummary } from "@/lib/joint-accounts/queries";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

/**
 * Un compte sur une ligne : nom, type, personnel ou joint, solde et menu. La
 * toucher ouvre ses opérations. Sur mobile, le type et le partage passent sous le
 * nom et le solde est centré en hauteur ; à partir de 768 px, tout est en colonnes.
 */
export function AccountRow({ account, today }: { account: AccountSummary; today: string }) {
  const { id, name, type, balance, joint, pendingRequest } = account;

  return (
    <li className="flex flex-wrap items-center gap-x-1 pr-2">
      <Link
        href={`/comptes/${id}`}
        className="grid min-w-0 flex-1 grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 py-3 pr-1 pl-4 outline-none hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset md:grid-cols-[minmax(0,1fr)_11rem_9rem_9rem]"
      >
        <span className="col-start-1 row-start-1 min-w-0 text-base font-semibold wrap-anywhere">
          {name}
        </span>
        {/* Sur ordinateur, ses deux éléments deviennent chacun une colonne. */}
        <span className="col-start-1 row-start-2 flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground md:contents">
          <span className="md:col-start-2 md:row-start-1">
            <span className="md:hidden">{getShortAccountTypeLabel(type)}</span>
            <span className="hidden md:inline">{getAccountTypeLabel(type)}</span>
          </span>
          <span aria-hidden className="md:hidden">
            ·
          </span>
          <span className="md:col-start-3 md:row-start-1">
            {joint ? "Joint" : "Personnel"}
            {pendingRequest && !joint ? (
              <span className="block text-xs text-brand">Demande en attente</span>
            ) : null}
          </span>
        </span>
        <span
          className={cn(
            "col-start-2 row-span-2 row-start-1 justify-self-end text-base font-semibold whitespace-nowrap tabular-nums md:col-start-4 md:row-span-1",
            balance < 0 && "text-destructive",
          )}
        >
          <span className="sr-only">Solde actuel : </span>
          {formatCents(balance)}
        </span>
      </Link>
      <AccountMenu account={account} today={today} />
    </li>
  );
}
