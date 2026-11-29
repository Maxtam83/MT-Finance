"use client";

import { Pencil } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { ActionDialog } from "@/components/molecules/action-dialog";
import { DeleteRuleButton } from "@/components/molecules/delete-rule-button";
import { MoveRuleButtons } from "@/components/molecules/move-rule-buttons";
import { RuleDescription } from "@/components/molecules/rule-description";
import { RuleForm } from "@/components/organisms/rule-form";
import type { RuleChoices } from "@/components/organisms/rule-form";
import { quote } from "@/lib/format";
import type { RuleSummary } from "@/lib/rules/queries";

interface RuleRowProps extends RuleChoices {
  rule: RuleSummary;
  /** Rang d'application, à partir de 1. */
  rank: number;
  isLast: boolean;
}

/** Une règle de la liste, numérotée, déplaçable et modifiable. */
export function RuleRow({ rule, rank, isLast, tags, accounts }: RuleRowProps) {
  const label = `la règle ${rank}`;
  // La liste n'est plus visible derrière la fenêtre : la règle visée y est rappelée.
  const subject =
    rule.pattern === null
      ? `Règle ${rank}, illisible.`
      : `Règle ${rank} : contient ${quote(rule.pattern)}.`;

  return (
    <li className="flex flex-wrap items-start gap-3 px-4 py-3">
      <span
        aria-label={`Priorité ${rank}`}
        className="flex size-7 shrink-0 items-center justify-center rounded-full border border-brand/20 bg-brand/10 text-xs font-semibold text-brand"
      >
        {rank}
      </span>
      <div className="min-w-40 flex-1">
        <RuleDescription rule={rule} />
      </div>
      <div className="ml-auto flex max-w-full flex-wrap items-center justify-end">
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
          {(close) => <RuleForm rule={rule} tags={tags} accounts={accounts} onClose={close} />}
        </ActionDialog>
        <DeleteRuleButton ruleId={rule.id} label={label} subject={subject} />
      </div>
    </li>
  );
}
