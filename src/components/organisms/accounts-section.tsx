import { EmptyState } from "@/components/molecules/empty-state";
import { SectionTitle } from "@/components/molecules/section-title";
import { AccountCard } from "@/components/organisms/account-card";
import { CreateAccountButton } from "@/components/organisms/create-account-button";
import type { AccountSummary } from "@/lib/joint-accounts/queries";

/** Grille de cartes de comptes. */
function AccountGrid({ accounts, today }: { accounts: readonly AccountSummary[]; today: string }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {accounts.map((account) => (
        <AccountCard key={account.id} account={account} today={today} />
      ))}
    </div>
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
        <AccountGrid accounts={active} today={today} />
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
          <AccountGrid accounts={archived} today={today} />
        </details>
      ) : null}
    </section>
  );
}
