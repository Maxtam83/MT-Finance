"use client";

import { useActionState } from "react";
import type { ComponentProps, ReactNode } from "react";
import { initialActionState } from "@/actions/action-state";
import { Button } from "@/components/atoms/button";
import { DialogClose } from "@/components/atoms/dialog";
import { FormMessage } from "@/components/atoms/form-message";
import { ActionDialog } from "@/components/molecules/action-dialog";
import { useNotifyingAction } from "@/providers/feedback-provider";
import type { FormServerAction } from "@/providers/feedback-provider";

type ButtonVariant = ComponentProps<typeof Button>["variant"];

export interface ConfirmationSettings {
  action: FormServerAction;
  /** Champs cachés envoyés à l'action ; une liste envoie le champ une fois par valeur. */
  fields: Readonly<Record<string, string | readonly string[]>>;
  /** Conséquence rappelée avant la confirmation. */
  warning: string;
  confirmLabel: string;
  confirmVariant?: ButtonVariant;
  /** Texte du bouton qui renonce à l'action. */
  cancelLabel?: string;
  /** Choix à faire avant de confirmer ; ses champs sont envoyés avec les autres. */
  choices?: ReactNode;
}

/** Confirmation d'une suppression, avec le titre de son écran. */
export interface RemovalSettings extends ConfirmationSettings {
  title: string;
}

export interface ConfirmActionProps extends ConfirmationSettings {
  /** Texte du premier bouton, ou nom accessible s'il n'affiche qu'une icône. */
  triggerLabel: string;
  triggerIcon?: ReactNode;
  triggerVariant?: ButtonVariant;
  title: string;
  /** Désigne l'élément visé : la liste n'est plus visible derrière la fenêtre. */
  subject?: string;
}

/** Contenu de la confirmation ; il se referme après un succès. */
export function ConfirmForm({
  action,
  fields,
  warning,
  confirmLabel,
  confirmVariant = "default",
  cancelLabel = "Annuler",
  choices,
  onDone,
}: ConfirmationSettings & { onDone: () => void }) {
  const notifyingAction = useNotifyingAction(action, onDone);
  const [state, formAction, isPending] = useActionState(notifyingAction, initialActionState);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {Object.entries(fields).flatMap(([name, value]) =>
        [value].flat().map((single) => (
          <input key={`${name}:${single}`} type="hidden" name={name} value={single} />
        )),
      )}
      <p className="text-sm">{warning}</p>
      {choices}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" variant={confirmVariant} disabled={isPending}>
          {confirmLabel}
        </Button>
        <DialogClose render={<Button type="button" size="lg" variant="ghost" />}>
          {cancelLabel}
        </DialogClose>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

/**
 * Action en deux temps : rien n'est envoyé sans une confirmation explicite, dans
 * une fenêtre sur ordinateur et sur un écran à part sur mobile.
 */
export function ConfirmAction({
  triggerLabel,
  triggerIcon,
  triggerVariant = "outline",
  title,
  subject,
  ...formProps
}: ConfirmActionProps) {
  return (
    <ActionDialog
      title={title}
      description={subject}
      trigger={
        <Button
          type="button"
          variant={triggerVariant}
          size={triggerIcon ? "icon-lg" : "lg"}
          // Un libellé long passe à la ligne au lieu de sortir de sa carte sur petit écran.
          className={
            triggerIcon ? undefined : "h-auto min-h-11 max-w-full shrink py-2 whitespace-normal"
          }
          aria-label={triggerIcon ? triggerLabel : undefined}
        >
          {triggerIcon ?? triggerLabel}
        </Button>
      }
    >
      {(close) => <ConfirmForm {...formProps} onDone={close} />}
    </ActionDialog>
  );
}
