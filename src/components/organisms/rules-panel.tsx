"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { ActionDialog } from "@/components/molecules/action-dialog";
import { EmptyState } from "@/components/molecules/empty-state";
import { RuleForm } from "@/components/organisms/rule-form";
import type { RuleChoices } from "@/components/organisms/rule-form";
import { RuleRow } from "@/components/organisms/rule-row";
import type { RuleSummary } from "@/lib/rules/queries";

interface RulesPanelProps extends RuleChoices {
  rules: readonly RuleSummary[];
}

/** Onglet des règles : explication, création et liste par priorité. */
export function RulesPanel({ rules, tags, accounts }: RulesPanelProps) {
  return (
    <section aria-label="Règles" className="flex flex-col gap-4">
      <p className="max-w-2xl text-sm text-muted-foreground">
        Chaque règle cherche son mot-clé dans le libellé de la banque, sans tenir compte des
        majuscules ni des accents. Si deux règles se contredisent, la plus haute l&apos;emporte.
        Enregistrer une règle met aussi à jour les transactions passées, sauf celles que vous avez
        corrigées à la main.
      </p>
      <div>
        <ActionDialog
          title="Nouvelle règle"
          description="Elle sera placée après les autres."
          trigger={
            <Button size="lg">
              <Plus aria-hidden />
              Nouvelle règle
            </Button>
          }
        >
          {(close) => <RuleForm tags={tags} accounts={accounts} onClose={close} />}
        </ActionDialog>
      </div>
      {rules.length > 0 ? (
        <ol className="glass divide-y divide-glass-border overflow-hidden rounded-3xl">
          {rules.map((rule, index) => (
            <RuleRow
              key={rule.id}
              rule={rule}
              rank={index + 1}
              isLast={index === rules.length - 1}
              tags={tags}
              accounts={accounts}
            />
          ))}
        </ol>
      ) : (
        <EmptyState message="Aucune règle pour le moment. Créez-en une pour catégoriser automatiquement." />
      )}
    </section>
  );
}
