"use client";

import { Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/atoms/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/atoms/dialog";
import { ShareAccountForm } from "@/components/organisms/share-account-form";
import { describeSharing, SHARE_ACCOUNT_TITLE } from "@/lib/joint-accounts/labels";
import { accountSharePath } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/**
 * Bouton « Transformer en compte joint ». Il ouvre un écran à part sur mobile et
 * une fenêtre à partir de 768 px. Les deux versions sont dans la page et le CSS
 * n'en montre qu'une : aucun saut à l'affichage selon la taille de l'écran.
 */
export function ShareAccountLauncher({
  accountId,
  accountName,
}: {
  accountId: string;
  accountName: string;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      {/* Mobile : une vraie page, que le bouton « retour » du téléphone referme. */}
      <Link
        href={accountSharePath(accountId)}
        className={cn(buttonVariants({ variant: "outline", size: "lg" }), "md:hidden")}
      >
        <Users aria-hidden />
        {SHARE_ACCOUNT_TITLE}
      </Link>
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogTrigger
          render={<Button variant="outline" size="lg" className="hidden md:inline-flex" />}
        >
          <Users aria-hidden />
          {SHARE_ACCOUNT_TITLE}
        </DialogTrigger>
        <DialogContent title={SHARE_ACCOUNT_TITLE} description={describeSharing(accountName)}>
          <ShareAccountForm
            accountId={accountId}
            onSent={() => setIsOpen(false)}
            secondaryAction={
              <DialogClose render={<Button type="button" size="lg" variant="ghost" />}>
                Annuler
              </DialogClose>
            }
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
