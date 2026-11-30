"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/actions/action-state";
import { validationFailure } from "@/actions/validation-failure";
import { requireAuth } from "@/lib/auth/guards";
import { RULES_PATH } from "@/lib/navigation";
import {
  createOwnedRule,
  deleteOwnedRule,
  moveOwnedRule,
  moveOwnedRuleTo,
  updateOwnedRule,
} from "@/lib/rules/service";
import {
  moveRuleSchema,
  moveRuleToSchema,
  ruleFormSchema,
  ruleIdSchema,
} from "@/lib/validations/rule";

// Chaque action est une route publique : `requireAuth` y est toujours appelé en
// premier, et l'identité de la personne vient uniquement de sa session.

/** Lit les champs d'une règle envoyés par le formulaire. */
function readRuleFields(formData: FormData) {
  return {
    pattern: formData.get("pattern"),
    accountId: formData.get("accountId"),
    tagId: formData.get("tagId"),
    replacementLabel: formData.get("replacementLabel"),
    isTransfer: formData.get("isTransfer"),
  };
}

/** Crée une règle. */
export async function createRule(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { user } = await requireAuth();

  const parsed = ruleFormSchema.safeParse(readRuleFields(formData));
  if (!parsed.success) return validationFailure(parsed.error);

  const result = await createOwnedRule(user.id, parsed.data);
  revalidatePath(RULES_PATH);
  return result;
}

/** Modifie une règle. */
export async function updateRule(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { user } = await requireAuth();

  const target = ruleIdSchema.safeParse({ ruleId: formData.get("ruleId") });
  if (!target.success) return validationFailure(target.error);
  const parsed = ruleFormSchema.safeParse(readRuleFields(formData));
  if (!parsed.success) return validationFailure(parsed.error);

  const result = await updateOwnedRule(user.id, target.data.ruleId, parsed.data);
  revalidatePath(RULES_PATH);
  return result;
}

/** Supprime une règle. */
export async function deleteRule(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { user } = await requireAuth();

  const target = ruleIdSchema.safeParse({ ruleId: formData.get("ruleId") });
  if (!target.success) return validationFailure(target.error);

  const result = await deleteOwnedRule(user.id, target.data.ruleId);
  revalidatePath(RULES_PATH);
  return result;
}

/** Monte ou descend une règle dans l'ordre de priorité. */
export async function moveRule(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { user } = await requireAuth();

  const parsed = moveRuleSchema.safeParse({
    ruleId: formData.get("ruleId"),
    direction: formData.get("direction"),
  });
  if (!parsed.success) return validationFailure(parsed.error);

  const result = await moveOwnedRule(user.id, parsed.data.ruleId, parsed.data.direction);
  revalidatePath(RULES_PATH);
  return result;
}

/** Déplace une règle à un rang donné de la liste. */
export async function moveRuleTo(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { user } = await requireAuth();

  const parsed = moveRuleToSchema.safeParse({
    ruleId: formData.get("ruleId"),
    position: formData.get("position"),
  });
  if (!parsed.success) return validationFailure(parsed.error);

  const result = await moveOwnedRuleTo(user.id, parsed.data.ruleId, parsed.data.position);
  revalidatePath(RULES_PATH);
  return result;
}
