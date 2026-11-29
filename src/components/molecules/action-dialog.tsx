"use client";

import type { ReactElement, ReactNode } from "react";
import { Dialog, DialogContent, DialogTrigger } from "@/components/atoms/dialog";
import { useHistoryDialog } from "@/hooks/use-history-dialog";

interface ActionDialogProps {
  /** Bouton qui ouvre la fenêtre, avec son contenu. */
  trigger: ReactElement;
  title: string;
  description?: string;
  /** Contenu de la fenêtre ; il reçoit la fonction qui la referme. */
  children: (close: () => void) => ReactNode;
}

/**
 * Règle de l'application : une action qui demande une saisie ou une confirmation
 * ne déplie rien dans la page. Elle ouvre une fenêtre sur ordinateur et un écran
 * à part sur mobile, sans faire défiler. Le contenu est recréé à chaque ouverture.
 */
export function ActionDialog({ trigger, title, description, children }: ActionDialogProps) {
  const { isOpen, setOpen, close } = useHistoryDialog();

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent title={title} description={description}>
        {children(close)}
      </DialogContent>
    </Dialog>
  );
}
