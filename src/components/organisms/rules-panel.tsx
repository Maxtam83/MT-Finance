"use client";

import { Plus } from "lucide-react";
import { initialActionState } from "@/actions/action-state";
import { Button } from "@/components/atoms/button";
import { FormMessage } from "@/components/atoms/form-message";
import { ActionDialog } from "@/components/molecules/action-dialog";
import { EmptyState } from "@/components/molecules/empty-state";
import { MoveModeBar } from "@/components/molecules/move-mode-bar";
import { RuleForm } from "@/components/organisms/rule-form";
import type { RuleChoices } from "@/components/organisms/rule-form";
import { RuleRow } from "@/components/organisms/rule-row";
import { useRuleOrder } from "@/hooks/use-rule-order";
import type { RuleSummary } from "@/lib/rules/queries";
import { cn } from "@/lib/utils";

interface RulesPanelProps extends RuleChoices {
  rules: readonly RuleSummary[];
}

/** Onglet des règles : explication, création et liste par priorité. */
export function RulesPanel({ rules, tags, accounts }: RulesPanelProps) {
  const { listRef, orderedRules, isMoving, state, rowReordering, ...moveMode } =
    useRuleOrder(rules);

  return (
    <section aria-label="Règles" className="flex flex-col gap-4">
      <p className="max-w-2xl text-sm text-muted-foreground">
        Une règle cherche un ou plusieurs mots-clés dans le libellé de la banque, sans tenir compte des majuscules
        ni des accents, sur tous les comptes si aucun n&apos;est indiqué. En cas de conflit, la plus
        haute l&apos;emporte. Le passé est mis à jour, sauf vos corrections manuelles.
      </p>
      {/* Masqué sans libérer sa place : la liste ne doit pas bouger sous le doigt. */}
      <div className={cn(isMoving && "invisible")}>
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
      {orderedRules.length > 0 ? (
        <>
          {/* Les deux aides occupent la même case, pour que la hauteur ne change pas. */}
          <div className="grid text-sm">
            <p
              aria-hidden={isMoving}
              className={cn("text-muted-foreground [grid-area:1/1]", isMoving && "invisible")}
            >
              <span className="md:hidden">
                Touchez une règle pour la modifier, gardez le doigt appuyé pour la déplacer,
                glissez vers la gauche pour la supprimer.
              </span>
              <span className="hidden md:inline">
                Pour déplacer une règle, maintenez le clic dessus puis glissez.
              </span>
            </p>
            <p
              aria-hidden={!isMoving}
              className={cn("font-medium text-brand [grid-area:1/1]", !isMoving && "invisible")}
            >
              Faites glisser une poignée, ou choisissez une règle puis utilisez Monter et Descendre.
            </p>
          </div>
          {isMoving ? null : (
            // Autre chemin vers le mode déplacement, au clavier ou au lecteur d'écran.
            <button
              type="button"
              onClick={moveMode.startMoving}
              className="sr-only self-start rounded-full text-sm font-medium text-brand focus:not-sr-only"
            >
              Réorganiser les règles
            </button>
          )}
          {/* La réussite est annoncée par le message de la page : seul un refus reste ici. */}
          <FormMessage state={state.status === "error" ? state : initialActionState} />
          <ol
            ref={listRef}
            className="glass divide-y divide-glass-border overflow-hidden rounded-3xl"
          >
            {orderedRules.map((rule, index) => (
              <RuleRow
                key={rule.id}
                rule={rule}
                rank={index + 1}
                isLast={index === orderedRules.length - 1}
                tags={tags}
                accounts={accounts}
                reordering={rowReordering(rule.id, index)}
              />
            ))}
          </ol>
        </>
      ) : (
        <EmptyState message="Aucune règle pour le moment. Créez-en une pour catégoriser automatiquement." />
      )}
      {isMoving ? (
        <MoveModeBar
          canMoveUp={moveMode.canMoveUp}
          canMoveDown={moveMode.canMoveDown}
          onUp={() => moveMode.moveSelected(-1)}
          onDown={() => moveMode.moveSelected(1)}
          onDone={moveMode.stopMoving}
        />
      ) : null}
    </section>
  );
}
