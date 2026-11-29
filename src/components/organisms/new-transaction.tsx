"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/atoms/button";
import { ActionDialog } from "@/components/molecules/action-dialog";
import { TransactionForm } from "@/components/organisms/transaction-form";
import type { EntryAccount } from "@/lib/transactions/queries";

export interface EntryChoices {
  accounts: readonly EntryAccount[];
  /** Jour courant au format AAAA-MM-JJ, calculé par le serveur. */
  today: string;
}

const TITLE = "Nouvelle opération";
const DESCRIPTION = "Elle restera en attente jusqu'à son relevé bancaire.";

/** Formulaire de saisie, ou invitation à créer un premier compte. */
function EntryContent({
  accounts,
  today,
  defaultAccountId,
  close,
}: EntryChoices & { defaultAccountId?: string; close: () => void }) {
  if (accounts.length === 0) {
    return (
      <p className="text-sm">
        Aucun compte actif.{" "}
        <Link href="/comptes" onClick={close} className="font-medium text-brand underline">
          Créez d&apos;abord un compte
        </Link>
        .
      </p>
    );
  }
  return (
    <TransactionForm
      accounts={accounts}
      today={today}
      defaultAccountId={defaultAccountId}
      onClose={close}
    />
  );
}

/** Bouton « Nouvelle opération » des pages, sur ordinateur. */
export function NewTransactionButton({
  defaultAccountId,
  ...choices
}: EntryChoices & { defaultAccountId?: string }) {
  return (
    <div className="hidden md:block">
      <ActionDialog
        title={TITLE}
        description={DESCRIPTION}
        trigger={
          <Button size="lg">
            <Plus aria-hidden />
            {TITLE}
          </Button>
        }
      >
        {(close) => (
          <EntryContent {...choices} defaultAccountId={defaultAccountId} close={close} />
        )}
      </ActionDialog>
    </div>
  );
}

/** Adresse de l'historique d'un compte, d'où son identifiant est repris. */
const ACCOUNT_PATH = /^\/comptes\/([^/]+)$/;

/**
 * Bouton flottant « + » du mobile, présent sur toutes les pages. Depuis la page
 * d'un compte, ce compte est déjà choisi.
 */
export function NewTransactionFab(choices: EntryChoices) {
  const accountId = ACCOUNT_PATH.exec(usePathname())?.[1];

  return (
    <ActionDialog
      title={TITLE}
      description={DESCRIPTION}
      trigger={
        <Button
          size="icon-lg"
          aria-label={TITLE}
          // Au-dessus de la navigation ; il s'efface pendant le déplacement des règles.
          className="fixed right-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-20 size-14 shadow-card md:hidden [body:has([data-slot=move-mode-bar])_&]:hidden [&_svg:not([class*='size-'])]:size-6"
        >
          <Plus />
        </Button>
      }
    >
      {(close) => <EntryContent {...choices} defaultAccountId={accountId} close={close} />}
    </ActionDialog>
  );
}
