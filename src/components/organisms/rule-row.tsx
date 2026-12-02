"use client";

import { Pencil } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { ActionDialog } from "@/components/molecules/action-dialog";
import { DeleteRuleButton, ruleRemoval } from "@/components/molecules/delete-rule-button";
import { GestureRow } from "@/components/molecules/gesture-row";
import { MoveRuleButtons } from "@/components/molecules/move-rule-buttons";
import { RuleDescription } from "@/components/molecules/rule-description";
import { RuleForm } from "@/components/organisms/rule-form";
import type { RuleChoices } from "@/components/organisms/rule-form";
import type { RowReordering } from "@/hooks/use-drag-reorder";
import { quote } from "@/lib/format";
import { splitPatterns } from "@/lib/rules/patterns";
import type { RuleSummary } from "@/lib/rules/queries";
import { cn } from "@/lib/utils";

interface RuleRowProps extends RuleChoices {
  rule: RuleSummary;
  /** Rang d'application, à partir de 1. */
  rank: number;
  isLast: boolean;
  /** Déplacement, piloté par la liste. */
  reordering: RowReordering;
}

/** Une règle de la liste, numérotée, déplaçable et modifiable. */
export function RuleRow({ rule, rank, isLast, tags, accounts, reordering }: RuleRowProps) {
  const label = `la règle ${rank}`;
  // La liste n'est plus visible derrière la fenêtre : la règle visée y est rappelée.
  const subject =
    rule.pattern === null
      ? `Règle ${rank}, illisible.`
      : `Règle ${rank} : contient ${splitPatterns(rule.pattern).map(quote).join(" ou ")}.`;

  /** Formulaire de modification, pour la fenêtre comme pour l'écran tactile. */
  function renderForm(close: () => void) {
    return <RuleForm rule={rule} tags={tags} accounts={accounts} onClose={close} />;
  }

  return (
    <GestureRow
      label={label}
      subject={subject}
      editTitle="Modifier la règle"
      editContent={renderForm}
      removal={ruleRemoval(rule.id)}
      reordering={reordering}
      className="grid grid-cols-[auto_1fr] items-start gap-x-3 px-4 py-3 md:grid-cols-[auto_1fr_auto] md:items-center"
    >
      <span
        aria-label={`Priorité ${rank}`}
        className="flex size-7 shrink-0 items-center justify-center rounded-full border border-brand/20 bg-brand/10 text-xs font-semibold text-brand"
      >
        {rank}
      </span>
      <RuleDescription rule={rule} />
      {/*
        Boutons réservés à l'ordinateur, au-dessus de la surface du clic maintenu.
        En mode déplacement, la poignée prend leur place.
      */}
      <div
        className={cn(
          "hidden md:relative md:z-[2] md:-mr-2 md:flex md:items-center md:justify-end",
          reordering.isActive && "md:invisible",
        )}
      >
        <MoveRuleButtons ruleId={rule.id} label={label} isFirst={rank === 1} isLast={isLast} />
        <ActionDialog
          title="Modifier la règle"
          description={subject}
          trigger={
            <Button variant="ghost" size="icon-lg" aria-label={`Modifier ${label}`}>
              <Pencil />
            </Button>
          }
        >
          {renderForm}
        </ActionDialog>
        <DeleteRuleButton ruleId={rule.id} label={label} subject={subject} />
      </div>
    </GestureRow>
  );
}
