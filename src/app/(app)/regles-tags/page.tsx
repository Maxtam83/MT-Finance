import type { Metadata } from "next";
import { TabLinks } from "@/components/molecules/tab-links";
import { RulesPanel } from "@/components/organisms/rules-panel";
import { TagsPanel } from "@/components/organisms/tags-panel";
import { PageTemplate } from "@/components/templates/page-template";
import { requireAuth } from "@/lib/auth/guards";
import { RULES_PATH } from "@/lib/navigation";
import { listRuleAccounts, listRules } from "@/lib/rules/queries";
import { listTags } from "@/lib/tags/queries";

export const metadata: Metadata = { title: "Règles & Tags" };

interface RulesAndTagsPageProps {
  searchParams: Promise<{ onglet?: string | string[] }>;
}

/** Lit ce que l'onglet des règles affiche et propose. */
async function RulesTab({ userId }: { userId: string }) {
  const [rules, tags, accounts] = await Promise.all([
    listRules(userId),
    listTags(userId),
    listRuleAccounts(userId),
  ]);
  return <RulesPanel rules={rules} tags={tags} accounts={accounts} />;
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
        await RulesTab({ userId: user.id })
      ) : (
        <TagsPanel tags={await listTags(user.id)} />
      )}
    </PageTemplate>
  );
}
