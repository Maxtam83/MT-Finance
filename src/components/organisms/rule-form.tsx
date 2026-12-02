"use client";

import { createRule, updateRule } from "@/actions/rules";
import { Button } from "@/components/atoms/button";
import { FormMessage } from "@/components/atoms/form-message";
import { CheckboxField } from "@/components/molecules/checkbox-field";
import { FormField } from "@/components/molecules/form-field";
import { SelectField } from "@/components/molecules/select-field";
import { TextareaField } from "@/components/molecules/textarea-field";
import { useActionForm } from "@/hooks/use-action-form";
import {
  RULE_LABEL_MAX_LENGTH,
  RULE_PATTERN_MAX_LENGTH,
  RULE_PATTERNS_MAX_COUNT,
} from "@/lib/rules/constants";
import type { RuleAccount, RuleSummary } from "@/lib/rules/queries";
import type { TagSummary } from "@/lib/tags/queries";
import { useNotifyingAction } from "@/providers/feedback-provider";

export interface RuleChoices {
  tags: readonly Pick<TagSummary, "id" | "name">[];
  accounts: readonly RuleAccount[];
}

interface RuleFormProps extends RuleChoices {
  /** Règle à modifier ; absente pour une création. */
  rule?: RuleSummary;
  onClose: () => void;
}

/** Comptes proposés. Le compte actuel d'une règle inactive reste listé, signalé. */
function accountOptions(accounts: readonly RuleAccount[], rule: RuleSummary | undefined) {
  const options = accounts.map(({ id, name, isShared, isActive }) => ({
    value: id,
    label: `${name}${isShared ? " · compte joint" : ""}${isActive ? "" : " · archivé"}`,
  }));
  const current = rule?.accountId;
  // Sans cette option, la liste afficherait « Tous les comptes » et
  // l'enregistrement élargirait la règle sans que la personne l'ait demandé.
  if (current && !accounts.some((account) => account.id === current)) {
    options.push({ value: current, label: `${rule.accountName ?? "Compte"} · indisponible` });
  }
  return [{ value: "", label: "Tous les comptes" }, ...options];
}

/** Création ou modification d'une règle. */
export function RuleForm({ rule, tags, accounts, onClose }: RuleFormProps) {
  const action = useNotifyingAction(rule ? updateRule : createRule, onClose);
  const { state, isPending, formProps } = useActionForm(action);
  const suffix = rule?.id ?? "nouvelle";

  return (
    <form {...formProps} className="flex w-full flex-col gap-4">
      {rule ? <input type="hidden" name="ruleId" value={rule.id} /> : null}
      <TextareaField
        id={`rule-pattern-${suffix}`}
        name="pattern"
        label="Mots-clés détectés dans le libellé bancaire"
        placeholder={"Ex. : mcdo\nburger king\nkfc"}
        defaultValue={rule?.pattern ?? ""}
        hint={`Un mot-clé par ligne : la règle s'applique dès que l'un d'eux est reconnu (${RULE_PATTERNS_MAX_COUNT} au plus, ${RULE_PATTERN_MAX_LENGTH} caractères chacun).`}
        rows={3}
        required
      />
      <SelectField
        id={`rule-account-${suffix}`}
        name="accountId"
        label="Compte visé"
        options={accountOptions(accounts, rule)}
        defaultValue={rule?.accountId ?? ""}
      />
      <SelectField
        id={`rule-tag-${suffix}`}
        name="tagId"
        label="Tag à associer"
        options={[
          { value: "", label: "Aucun tag" },
          ...tags.map((tag) => ({ value: tag.id, label: tag.name })),
        ]}
        defaultValue={rule?.tag?.id ?? ""}
        hint="Choisissez au moins une action : tag, libellé de substitution ou virement interne."
      />
      <FormField
        id={`rule-label-${suffix}`}
        name="replacementLabel"
        label="Libellé de substitution (facultatif)"
        placeholder="Ex. : Abonnement Free"
        defaultValue={rule?.replacementLabel ?? ""}
        maxLength={RULE_LABEL_MAX_LENGTH}
      />
      <CheckboxField
        id={`rule-transfer-${suffix}`}
        name="isTransfer"
        label="Virement interne"
        hint="Les opérations de relevé reconnues deviennent des virements entre vos comptes. Un IBAN fait un mot-clé précis."
        defaultChecked={rule?.isTransfer ?? false}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" disabled={isPending}>
          {isPending ? "Application en cours…" : rule ? "Enregistrer" : "Créer la règle"}
        </Button>
        <Button type="button" size="lg" variant="ghost" onClick={onClose}>
          Annuler
        </Button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
