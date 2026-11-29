import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BackLink } from "@/components/molecules/back-link";
import { ShareAccountScreen } from "@/components/organisms/share-account-screen";
import { PageTemplate } from "@/components/templates/page-template";
import { requireAuth } from "@/lib/auth/guards";
import { describeSharing, SHARE_ACCOUNT_TITLE } from "@/lib/joint-accounts/labels";
import { findShareableAccount } from "@/lib/joint-accounts/queries";
import { ACCOUNTS_PATH } from "@/lib/navigation";

export const metadata: Metadata = { title: "Compte joint" };

interface ShareAccountPageProps {
  params: Promise<{ accountId: string }>;
}

/** Partage d'un compte sur son propre écran, utilisé sur mobile. */
export default async function ShareAccountPage({ params }: ShareAccountPageProps) {
  const { user } = await requireAuth();
  const account = await findShareableAccount(user.id, (await params).accountId);
  // Même renvoi pour un compte inexistant, d'autrui ou non partageable : rien n'est révélé.
  if (!account) redirect(ACCOUNTS_PATH);

  return (
    <>
      <BackLink href={ACCOUNTS_PATH} label="Retour aux comptes" />
      <PageTemplate title={SHARE_ACCOUNT_TITLE} description={describeSharing(account.name)}>
        <ShareAccountScreen accountId={account.id} />
      </PageTemplate>
    </>
  );
}
