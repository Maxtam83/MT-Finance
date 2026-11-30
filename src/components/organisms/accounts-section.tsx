import { EmptyState } from "@/components/molecules/empty-state";
import { SectionTitle } from "@/components/molecules/section-title";
import { AccountRow } from "@/components/organisms/account-row";
import { CreateAccountButton } from "@/components/organisms/create-account-button";
import type { AccountSummary } from "@/lib/joint-accounts/queries";

/** Liste de comptes, une ligne chacun. */
function AccountList({ accounts, today }: { accounts: readonly AccountSummary[]; today: string }) {
  return (
    <ul className="glass divide-y divide-glass-border overflow-hidden rounded-3xl">
      {accounts.map((account) => (
        <AccountRow key={account.id} account={account} today={today} />
      ))}
    </ul>
  );
}

/** Comptes de la personne connectée ; les comptes archivés sont repliés à part. */
export function AccountsSection({
  accounts,
  today,
}: {
  accounts: readonly AccountSummary[];
  today: string;
}) {
  const active = accounts.filter((account) => account.isActive);
  const archived = accounts.filter((account) => !account.isActive);

  return (
    <section className="flex flex-col gap-4">
      <SectionTitle title="Mes comptes" />
      <div>
        <CreateAccountButton today={today} />
      </div>
      {active.length > 0 ? (
        <AccountList accounts={active} today={today} />
      ) : (
        <EmptyState
          message={
            archived.length > 0
              ? "Tous vos comptes sont archivés."
              : "Aucun compte pour le moment. Créez le premier avec « Nouveau compte »."
          }
        />
      )}
      {archived.length > 0 ? (
        <details>
          <summary className="cursor-pointer font-medium text-brand">
            Comptes archivés ({archived.length})
          </summary>
          <p className="mt-2 mb-4 text-sm text-muted-foreground">
            Ils sont masqués des calculs. Leur historique est conservé.
          </p>
          <AccountList accounts={archived} today={today} />
        </details>
      ) : null}
    </section>
  );
}
