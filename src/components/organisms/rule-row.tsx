"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/atoms/button";
import { DeleteRuleButton } from "@/components/molecules/delete-rule-button";
import { MoveRuleButtons } from "@/components/molecules/move-rule-buttons";
import { RuleDescription } from "@/components/molecules/rule-description";
import { RuleForm } from "@/components/organisms/rule-form";
import type { RuleChoices } from "@/components/organisms/rule-form";
import type { RuleSummary } from "@/lib/rules/queries";

interface RuleRowProps extends RuleChoices {
  rule: RuleSummary;
  /** Rang d'application, à partir de 1. */
  rank: number;
  isLast: boolean;
}

/** Une règle de la liste, numérotée, déplaçable et modifiable sur place. */
export function RuleRow({ rule, rank, isLast, tags, accounts }: RuleRowProps) {
  const [isEditing, setIsEditing] = useState(false);
  const label = `la règle ${rank}`;

  if (isEditing) {
    return (
      <li className="p-4">
        <RuleForm
          rule={rule}
          tags={tags}
          accounts={accounts}
          onClose={() => setIsEditing(false)}
        />
      </li>
    );
  }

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
        <Button
          variant="ghost"
          size="icon-lg"
          aria-label={`Modifier ${label}`}
          onClick={() => setIsEditing(true)}
        >
          <Pencil />
        </Button>
        <DeleteRuleButton ruleId={rule.id} label={label} />
      </div>
    </li>
  );
}
