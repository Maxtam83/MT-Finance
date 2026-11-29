"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useActionState } from "react";
import { initialActionState } from "@/actions/action-state";
import { moveRule } from "@/actions/rules";
import { Button } from "@/components/atoms/button";
import { FormMessage } from "@/components/atoms/form-message";
import { useNotifyingAction } from "@/providers/feedback-provider";

interface MoveRuleButtonsProps {
  ruleId: string;
  /** Désignation de la règle, pour le nom accessible des boutons. */
  label: string;
  isFirst: boolean;
  isLast: boolean;
}

/** Réordonne une règle : la plus haute est la plus prioritaire. */
export function MoveRuleButtons({ ruleId, label, isFirst, isLast }: MoveRuleButtonsProps) {
  const action = useNotifyingAction(moveRule);
  const [state, formAction, isPending] = useActionState(action, initialActionState);

  return (
    <form action={formAction} className="flex flex-wrap items-center">
      <input type="hidden" name="ruleId" value={ruleId} />
      <Button
        type="submit"
        name="direction"
        value="up"
        variant="ghost"
        size="icon-lg"
        aria-label={`Monter ${label}`}
        disabled={isFirst || isPending}
      >
        <ArrowUp />
      </Button>
      <Button
        type="submit"
        name="direction"
        value="down"
        variant="ghost"
        size="icon-lg"
        aria-label={`Descendre ${label}`}
        disabled={isLast || isPending}
      >
        <ArrowDown />
      </Button>
      {/* Seul un refus s'affiche ici : la réussite est annoncée au niveau de la page. */}
      {state.status === "error" ? <FormMessage state={state} /> : null}
    </form>
  );
}
