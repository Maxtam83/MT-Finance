"use client";

import {
  Archive,
  ArchiveRestore,
  Copy,
  Ellipsis,
  LogOut,
  Pencil,
  Trash2,
  UserX,
  Users,
} from "lucide-react";
import { startTransition, useActionState, useState } from "react";
import type { ReactNode } from "react";
import { restoreAccount } from "@/actions/accounts";
import { initialActionState } from "@/actions/action-state";
import { Button } from "@/components/atoms/button";
import { Dialog, DialogClose, DialogContent } from "@/components/atoms/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/atoms/dropdown-menu";
import { FormMessage } from "@/components/atoms/form-message";
import {
  archiveConfirmation,
  cancelRequestConfirmation,
  endSharingConfirmation,
} from "@/components/molecules/account-confirmations";
import { AccountIdField } from "@/components/molecules/account-id-field";
import { ConfirmForm } from "@/components/molecules/confirm-action";
import type { RemovalSettings } from "@/components/molecules/confirm-action";
import { AccountForm } from "@/components/organisms/account-form";
import { DeleteAccountForm } from "@/components/organisms/delete-account-form";
import { ShareAccountForm } from "@/components/organisms/share-account-form";
import { useHistoryDialog } from "@/hooks/use-history-dialog";
import { formatDate, quote } from "@/lib/format";
import type { AccountSummary } from "@/lib/joint-accounts/queries";
import { useNotify, useNotifyingAction } from "@/providers/feedback-provider";

/** Écran ouvert depuis le menu : son titre, son rappel et son contenu. */
interface Screen {
  title: string;
  description: string;
  content: ReactNode;
}

type ScreenName = "edit" | "share" | "end" | "cancel" | "archive" | "delete" | "id";

/**
 * Menu « … » d'un compte. Il ne propose que ce que la personne peut faire dans
 * l'état actuel du compte ; chaque saisie ou confirmation s'ouvre à part.
 */
export function AccountMenu({ account, today }: { account: AccountSummary; today: string }) {
  const { id, name, isActive, isOwner, joint, pendingRequest } = account;
  const dialog = useHistoryDialog();
  const [screenName, setScreenName] = useState<ScreenName>("edit");
  const notify = useNotify();
  const [restoreState, restore] = useActionState(
    useNotifyingAction(restoreAccount),
    initialActionState,
  );

  /** Ouvre l'écran demandé par le menu. */
  function open(next: ScreenName) {
    setScreenName(next);
    dialog.setOpen(true);
  }

  /** Copie l'identifiant ; en cas de refus du navigateur, l'affiche pour le sélectionner. */
  async function copyId() {
    try {
      await navigator.clipboard.writeText(id);
      notify("Identifiant du compte copié.");
    } catch {
      open("id");
    }
  }

  /** Réactive le compte, sans autre confirmation. */
  function reactivate() {
    const fields = new FormData();
    fields.set("accountId", id);
    startTransition(() => restore(fields));
  }

  /** Confirmation affichée dans l'écran du menu. */
  const confirmation = (settings: RemovalSettings): Screen => ({
    title: settings.title,
    description: quote(name),
    content: <ConfirmForm {...settings} onDone={dialog.close} />,
  });

  /** Contenu de l'écran ouvert. */
  function describeScreen(): Screen {
    if (screenName === "share") {
      return {
        title: "Transformer en compte joint",
        description: `Partagez ${quote(name)} avec une autre personne. Elle devra valider la demande.`,
        content: (
          <ShareAccountForm
            accountId={id}
            onSent={dialog.close}
            secondaryAction={
              <DialogClose render={<Button type="button" size="lg" variant="ghost" />}>
                Annuler
              </DialogClose>
            }
          />
        ),
      };
    }
    // Le partage ou la demande peuvent disparaître pendant que l'écran se referme.
    if (screenName === "end" && joint) {
      const settings = endSharingConfirmation(id, isOwner, joint.sharedWith);
      return {
        ...confirmation(settings),
        description: `Compte ${quote(name)} partagé avec ${joint.sharedWith}.`,
      };
    }
    if (screenName === "cancel" && pendingRequest) {
      return {
        ...confirmation(cancelRequestConfirmation(pendingRequest.id)),
        description: `Demande envoyée à ${pendingRequest.inviteeEmail}, valable jusqu'au ${formatDate(pendingRequest.expiresAt)}.`,
      };
    }
    if (screenName === "archive") return confirmation(archiveConfirmation(id, joint !== null));
    if (screenName === "delete") {
      return {
        title: "Supprimer définitivement",
        description: quote(name),
        content: <DeleteAccountForm accountId={id} accountName={name} onDone={dialog.close} />,
      };
    }
    if (screenName === "id") {
      return {
        title: "Identifiant du compte",
        description: "La copie automatique a échoué : sélectionnez l'identifiant.",
        content: <AccountIdField accountId={id} accountName={name} />,
      };
    }
    return {
      title: "Modifier le compte",
      description: quote(name),
      content: <AccountForm account={account} today={today} onClose={dialog.close} />,
    };
  }

  const screen = describeScreen();

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="icon-lg" aria-label={`Actions du compte ${name}`} />
          }
        >
          <Ellipsis />
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          {isOwner ? (
            <DropdownMenuItem onClick={() => open("edit")}>
              <Pencil aria-hidden />
              Modifier les informations
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onClick={copyId}>
            <Copy aria-hidden />
            Copier l&apos;identifiant
          </DropdownMenuItem>
          {joint ? (
            <DropdownMenuItem onClick={() => open("end")}>
              {isOwner ? <UserX aria-hidden /> : <LogOut aria-hidden />}
              {isOwner ? "Arrêter le partage" : "Quitter le compte joint"}
            </DropdownMenuItem>
          ) : null}
          {!joint && pendingRequest ? (
            <DropdownMenuItem onClick={() => open("cancel")}>
              <UserX aria-hidden />
              Annuler la demande de partage
            </DropdownMenuItem>
          ) : null}
          {!joint && !pendingRequest && isOwner && isActive ? (
            <DropdownMenuItem onClick={() => open("share")}>
              <Users aria-hidden />
              Transformer en compte joint
            </DropdownMenuItem>
          ) : null}
          {isOwner ? (
            <>
              <DropdownMenuSeparator />
              {isActive ? (
                <DropdownMenuItem onClick={() => open("archive")}>
                  <Archive aria-hidden />
                  Archiver
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onClick={reactivate}>
                  <ArchiveRestore aria-hidden />
                  Réactiver
                </DropdownMenuItem>
              )}
              <DropdownMenuItem isDestructive disabled={joint !== null} onClick={() => open("delete")}>
                <Trash2 aria-hidden />
                <span>
                  Supprimer
                  {joint ? (
                    <span className="block text-xs">Arrêtez d&apos;abord le partage</span>
                  ) : null}
                </span>
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {/* La réussite est annoncée par le message de la page : seul un refus reste ici. */}
      <FormMessage state={restoreState.status === "error" ? restoreState : initialActionState} />
      <Dialog open={dialog.isOpen} onOpenChange={dialog.setOpen}>
        <DialogContent title={screen.title} description={screen.description}>
          {screen.content}
        </DialogContent>
      </Dialog>
    </>
  );
}
