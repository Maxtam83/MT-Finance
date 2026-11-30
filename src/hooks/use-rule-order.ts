"use client";

import {
  startTransition,
  useActionState,
  useCallback,
  useEffect,
  useOptimistic,
  useState,
} from "react";
import { initialActionState } from "@/actions/action-state";
import { moveRuleTo } from "@/actions/rules";
import { useDragReorder } from "@/hooks/use-drag-reorder";
import type { RowReordering } from "@/hooks/use-drag-reorder";
import { useHistoryDialog } from "@/hooks/use-history-dialog";
import { moveToIndex, rowShift } from "@/lib/reorder";
import type { RuleSummary } from "@/lib/rules/queries";
import { useNotifyingAction } from "@/providers/feedback-provider";

/** Déplacement demandé : la règle et son nouveau rang, compté à partir de 1. */
interface Move {
  id: string;
  rank: number;
}

/**
 * Réorganisation des règles : mode déplacement, sélection, glisser et
 * envoi du nouveau rang. La liste montre le nouvel ordre sans attendre le serveur,
 * et revient à l'ancien si celui-ci refuse.
 */
export function useRuleOrder(rules: readonly RuleSummary[]) {
  const [orderedRules, showMove] = useOptimistic(rules, (list, { id, rank }: Move) =>
    moveToIndex(list, id, rank - 1),
  );
  const [state, sendMove] = useActionState(useNotifyingAction(moveRuleTo), initialActionState);
  // Le mode a son entrée d'historique : le retour du téléphone le quitte sans changer de page.
  const mode = useHistoryDialog();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const move = useCallback(
    (id: string, rank: number) => {
      const fields = new FormData();
      fields.set("ruleId", id);
      fields.set("position", String(rank));
      startTransition(() => {
        showMove({ id, rank });
        sendMove(fields);
      });
    },
    [showMove, sendMove],
  );
  const { listRef, drag, start, update, finish, cancel } = useDragReorder(move);

  const { isOpen: isModeOpen, close: closeMode } = mode;
  useEffect(() => {
    if (!isModeOpen) return;
    /** Échap quitte le mode et abandonne un glisser en cours. */
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      cancel();
      closeMode();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isModeOpen, closeMode, cancel]);

  /** Entre dans le mode déplacement, avec la règle à sélectionner s'il y en a une. */
  function enterMoveMode(id: string | null) {
    if (!mode.isOpen) mode.setOpen(true);
    setSelectedId(id);
  }

  const selectedIndex = mode.isOpen
    ? orderedRules.findIndex((rule) => rule.id === selectedId)
    : -1;
  const canMoveUp = selectedIndex > 0;
  const canMoveDown = selectedIndex >= 0 && selectedIndex < orderedRules.length - 1;

  /** Déplace d'un rang la règle sélectionnée ; les boutons sont inactifs sans elle. */
  function moveSelected(step: -1 | 1) {
    move(orderedRules[selectedIndex]!.id, selectedIndex + 1 + step);
  }

  /** État et commandes de déplacement d'une ligne. */
  function rowReordering(id: string, index: number): RowReordering {
    return {
      isActive: mode.isOpen,
      isSelected: mode.isOpen && selectedId === id,
      isDragged: drag?.id === id,
      shift: drag ? rowShift(index, drag) : null,
      onSelect: () => setSelectedId(id),
      drag: {
        start: (pointerY) => {
          enterMoveMode(id);
          start(id, index, pointerY);
        },
        move: update,
        end: finish,
        cancel,
      },
    };
  }

  return {
    orderedRules,
    state,
    listRef,
    isMoving: mode.isOpen,
    startMoving: () => enterMoveMode(null),
    stopMoving: mode.close,
    canMoveUp,
    canMoveDown,
    moveSelected,
    rowReordering,
  };
}
