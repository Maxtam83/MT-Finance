import { ReceiptText, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/atoms/button";
import { Card, CardContent } from "@/components/atoms/card";
import { AccountBadges } from "@/components/molecules/account-badges";
import { AccountIdField } from "@/components/molecules/account-id-field";
import { CardHeading } from "@/components/molecules/card-heading";
import { InfoList } from "@/components/molecules/info-list";
import { AccountActions } from "@/components/organisms/account-actions";
import { AccountSharing } from "@/components/organisms/account-sharing";
import { getAccountTypeLabel } from "@/lib/accounts/labels";
import { formatDate } from "@/lib/format";
import type { AccountSummary } from "@/lib/joint-accounts/queries";
import { formatCents } from "@/lib/money";

/** Un compte : ses réglages, son identifiant, son partage et sa gestion. */
export function AccountCard({ account, today }: { account: AccountSummary; today: string }) {
  const { id, name, type, scope, isActive, isOwner, joint } = account;

  return (
    <Card>
      <CardHeading
        icon={joint ? <Users /> : <Wallet />}
        title={name}
        description={getAccountTypeLabel(type)}
      />
      <CardContent className="flex flex-col items-start gap-4">
        <AccountBadges
          scope={scope}
          isActive={isActive}
          isShared={joint !== null}
          isOwner={isOwner}
        />
        <InfoList
          items={[
            { term: "Solde initial", value: formatCents(account.initialBalance) },
            { term: "Date de départ", value: formatDate(account.initialBalanceDate) },
          ]}
        />
        <Link
          href={`/comptes/${id}`}
          className={buttonVariants({ variant: "outline", size: "lg" })}
          aria-label={`Voir les opérations du compte ${name}`}
        >
          <ReceiptText aria-hidden />
          Voir les opérations
        </Link>
        <AccountIdField accountId={id} accountName={name} />
        <AccountSharing account={account} />
        {isOwner ? (
          <AccountActions account={account} today={today} />
        ) : (
          <p className="text-xs text-muted-foreground">
            Seul le propriétaire peut modifier ou archiver ce compte.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
