"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Card, CardContent } from "@/components/atoms/card";
import { ShareAccountForm } from "@/components/organisms/share-account-form";
import { ACCOUNTS_PATH } from "@/lib/navigation";

/** Écran de partage : une fois la demande envoyée, il ramène aux comptes. */
export function ShareAccountScreen({ accountId }: { accountId: string }) {
  const router = useRouter();

  // Next.js garde le défilement de la liste d'où l'on vient : sans ce retour en
  // haut, le lien « Retour aux comptes » s'ouvre caché sous l'en-tête.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <Card className="max-w-xl">
      <CardContent>
        {/* `replace` : revenir en arrière ne rouvre pas un formulaire déjà envoyé. */}
        <ShareAccountForm accountId={accountId} onSent={() => router.replace(ACCOUNTS_PATH)} />
      </CardContent>
    </Card>
  );
}
