import type { Metadata } from "next";
import { EmptyState } from "@/components/molecules/empty-state";
import { TabLinks } from "@/components/molecules/tab-links";
import { TagsPanel } from "@/components/organisms/tags-panel";
import { PageTemplate } from "@/components/templates/page-template";
import { requireAuth } from "@/lib/auth/guards";
import { RULES_PATH } from "@/lib/navigation";
import { listTags } from "@/lib/tags/queries";

export const metadata: Metadata = { title: "Règles & Tags" };

interface RulesAndTagsPageProps {
  searchParams: Promise<{ onglet?: string | string[] }>;
}

/** Tags et règles de catégorisation, sur deux onglets. */
export default async function RulesAndTagsPage({ searchParams }: RulesAndTagsPageProps) {
  const { user } = await requireAuth();
  // Toute autre valeur de l'adresse mène à l'onglet des tags.
  const isRulesTab = (await searchParams).onglet === "regles";

  return (
    <PageTemplate title="Règles & Tags" description="Catégorisation de vos opérations.">
      <TabLinks
        label="Rubriques"
        tabs={[
          { href: RULES_PATH, label: "Tags", isActive: !isRulesTab },
          { href: `${RULES_PATH}?onglet=regles`, label: "Règles", isActive: isRulesTab },
        ]}
      />
      {isRulesTab ? (
        <EmptyState message="Les règles arrivent à l'étape suivante." />
      ) : (
        <TagsPanel tags={await listTags(user.id)} />
      )}
    </PageTemplate>
  );
}
