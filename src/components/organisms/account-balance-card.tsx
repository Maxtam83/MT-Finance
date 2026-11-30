import { Card, CardContent } from "@/components/atoms/card";
import { countLabel, formatDate } from "@/lib/format";
import { formatCents } from "@/lib/money";
import type { AccountOverview } from "@/lib/transactions/queries";
import { cn } from "@/lib/utils";

/** Solde calculé d'un compte et saisies encore attendues sur un relevé. */
export function AccountBalanceCard({ account }: { account: AccountOverview }) {
  const { balance, pendingCount, initialBalance, initialBalanceDate } = account;

  return (
    <Card>
      <CardContent className="flex flex-col gap-1">
        <p className="text-muted-foreground">Solde actuel</p>
        <p
          className={cn(
            "text-4xl font-extrabold tracking-tight wrap-anywhere tabular-nums",
            balance < 0 && "text-destructive",
          )}
        >
          {formatCents(balance)}
        </p>
        <p className="text-muted-foreground">
          {pendingCount === 0
            ? "Aucune opération en attente de relevé."
            : `${countLabel(pendingCount, "opération")} en attente de relevé.`}
        </p>
        <p className="text-xs text-muted-foreground">
          Depuis un solde de {formatCents(initialBalance)} le {formatDate(initialBalanceDate)}.
        </p>
      </CardContent>
    </Card>
  );
}
