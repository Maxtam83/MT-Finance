import type { Metadata } from "next";
import { AccountIdentityCard } from "@/components/organisms/account-identity-card";
import { PasskeyCard } from "@/components/organisms/passkey-card";
import { PageTemplate } from "@/components/templates/page-template";
import { requireAuth } from "@/lib/auth/guards";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Paramètres" };

/** Paramètres du compte de la personne connectée. */
export default async function SettingsPage() {
  const { user } = await requireAuth();
  const passkeyCount = await prisma.passkey.count({ where: { userId: user.id } });

  return (
    <PageTemplate title="Paramètres" description="Les réglages de votre compte.">
      <div className="grid gap-4 md:grid-cols-2">
        {/* Sur ordinateur, le menu latéral affiche déjà le compte et son rôle. */}
        <AccountIdentityCard email={user.email} role={user.role} className="md:hidden" />
        <PasskeyCard passkeyCount={passkeyCount} />
      </div>
    </PageTemplate>
  );
}
