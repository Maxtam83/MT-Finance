"use client";

import { Tag, TextCursorInput, Trash2 } from "lucide-react";
import type { ComponentProps, ReactElement } from "react";
import { Button } from "@/components/atoms/button";
import { ActionDialog } from "@/components/molecules/action-dialog";
import {
  BulkDeleteForm,
  BulkLabelForm,
  BulkTagForm,
} from "@/components/organisms/bulk-transaction-forms";
import type { BulkTarget } from "@/components/organisms/bulk-transaction-forms";
import { countLabel } from "@/lib/format";
import type { TagOption } from "@/lib/transactions/queries";

interface TransactionSelectionBarProps extends BulkTarget {
  /** Nombre d'opérations affichées, que « Tout sélectionner » peut cocher. */
  shownCount: number;
  tags: readonly TagOption[];
  onSelectAll: () => void;
  onClear: () => void;
  /** Quitte la sélection. */
  onFinish: () => void;
}

/** Icône au-dessus du libellé, comme dans la navigation : le texte tient dès 320 px. */
const ACTION_CLASSES = "h-12 min-w-0 flex-1 flex-col gap-0.5 rounded-2xl px-1 text-xs";

/** Bouton d'une action ; il relaie ce que la fenêtre lui donne pour s'ouvrir. */
function ActionTrigger({
  icon,
  label,
  className = "",
  ...buttonProps
}: ComponentProps<typeof Button> & { icon: ReactElement; label: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      className={`${ACTION_CLASSES} ${className}`}
      {...buttonProps}
    >
      {icon}
      {label}
    </Button>
  );
}

/**
 * Barre des actions en lot. Sur mobile, elle prend la place de la navigation ;
 * sur ordinateur, elle flotte en bas, au centre. Elle agit sur les opérations
 * cochées dans l'historique.
 */
export function TransactionSelectionBar({
  accountId,
  transactionIds,
  shownCount,
  tags,
  onSelectAll,
  onClear,
  onFinish,
}: TransactionSelectionBarProps) {
  const count = transactionIds.length;
  const isEmpty = count === 0;
  const isAll = count === shownCount;
  const target = { accountId, transactionIds };
  const description = `Pour ${countLabel(count, "opération")}.`;

  /** Ferme l'écran de l'action, puis quitte la sélection. */
  const finishWith = (close: () => void) => () => {
    close();
    onFinish();
  };

  return (
    <div
      role="group"
      data-slot="selection-bar"
      aria-label="Actions sur les opérations sélectionnées"
      className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 flex flex-col gap-2 rounded-3xl border border-glass-border bg-popover p-2 shadow-card md:inset-x-auto md:bottom-6 md:left-1/2 md:w-136 md:-translate-x-1/2"
    >
      <div className="flex items-center justify-between gap-2 px-2 text-sm">
        <p role="status" className="font-medium">
          {count} sur {shownCount} sélectionnées
        </p>
        <Button type="button" variant="link" size="sm" onClick={isAll ? onClear : onSelectAll}>
          {isAll ? "Tout désélectionner" : "Tout sélectionner"}
        </Button>
      </div>
      <div className="flex gap-2">
        <ActionDialog
          title="Changer le tag"
          description={description}
          trigger={<ActionTrigger icon={<Tag aria-hidden />} label="Tag" disabled={isEmpty} />}
        >
          {(close) => (
            <BulkTagForm {...target} tags={tags} onCancel={close} onDone={finishWith(close)} />
          )}
        </ActionDialog>
        <ActionDialog
          title="Changer le libellé"
          description={description}
          trigger={
            <ActionTrigger icon={<TextCursorInput aria-hidden />} label="Libellé" disabled={isEmpty} />
          }
        >
          {(close) => <BulkLabelForm {...target} onCancel={close} onDone={finishWith(close)} />}
        </ActionDialog>
        <ActionDialog
          title="Supprimer les opérations"
          description={description}
          trigger={
            <ActionTrigger
              icon={<Trash2 aria-hidden />}
              label="Supprimer"
              disabled={isEmpty}
              className="text-destructive"
            />
          }
        >
          {(close) => <BulkDeleteForm {...target} onCancel={close} onDone={finishWith(close)} />}
        </ActionDialog>
        <Button type="button" size="lg" className="h-12 px-4" onClick={onFinish}>
          Terminé
        </Button>
      </div>
    </div>
  );
}
