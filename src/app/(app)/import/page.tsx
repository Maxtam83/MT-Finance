import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/molecules/empty-state";
import { ImportWizard } from "@/components/organisms/import-wizard";
import { PageTemplate } from "@/components/templates/page-template";
import { requireAuth } from "@/lib/auth/guards";
import { listImportAccounts } from "@/lib/import/queries";

export const metadata: Metadata = { title: "Import" };

/** Page d'import des relevés bancaires. */
export default async function ImportPage() {
  const { user } = await requireAuth();
  const accounts = await listImportAccounts(user.id);

  return (
    <PageTemplate title="Import" description="Ajoutez les opérations d'un relevé bancaire.">
      {accounts.length > 0 ? (
        <ImportWizard accounts={accounts} />
      ) : (
        <div className="flex flex-col items-center gap-4">
          <div className="w-full">
            <EmptyState message="Aucun compte courant, professionnel ou d'épargne actif ne peut recevoir un relevé." />
          </div>
          <Link href="/comptes" className="text-sm font-medium text-brand">
            Gérer mes comptes
          </Link>
        </div>
      )}
    </PageTemplate>
  );
}
