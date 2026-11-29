"use client";

import { createTag, updateTag } from "@/actions/tags";
import { Button } from "@/components/atoms/button";
import { FormMessage } from "@/components/atoms/form-message";
import { ColorField } from "@/components/molecules/color-field";
import { FormField } from "@/components/molecules/form-field";
import { SelectField } from "@/components/molecules/select-field";
import { useActionForm } from "@/hooks/use-action-form";
import {
  DEFAULT_TAG_COLOR,
  TAG_NAME_MAX_LENGTH,
  TAG_NATURE_LABELS,
  TAG_NATURES,
} from "@/lib/tags/constants";
import type { TagSummary } from "@/lib/tags/queries";
import { useNotifyingAction } from "@/providers/feedback-provider";

const NATURE_OPTIONS = TAG_NATURES.map((value) => ({
  value,
  label: TAG_NATURE_LABELS[value].name,
}));
const NATURE_HINT = TAG_NATURES.map(
  (value) => `${TAG_NATURE_LABELS[value].name} : ${TAG_NATURE_LABELS[value].examples}.`,
).join(" ");

/** Création ou modification d'un tag. */
export function TagForm({ tag, onClose }: { tag?: TagSummary; onClose: () => void }) {
  const action = useNotifyingAction(tag ? updateTag : createTag, onClose);
  const { state, isPending, formProps } = useActionForm(action);
  const suffix = tag?.id ?? "nouveau";

  return (
    <form {...formProps} className="flex w-full flex-col gap-4">
      {tag ? <input type="hidden" name="tagId" value={tag.id} /> : null}
      <FormField
        id={`tag-name-${suffix}`}
        name="name"
        label="Nom du tag"
        placeholder="Ex. : Restaurant"
        defaultValue={tag?.name}
        maxLength={TAG_NAME_MAX_LENGTH}
        required
      />
      <ColorField
        id={`tag-color-${suffix}`}
        name="color"
        label="Couleur"
        defaultValue={tag?.color ?? DEFAULT_TAG_COLOR}
      />
      <SelectField
        id={`tag-nature-${suffix}`}
        name="nature"
        label="Nature"
        options={NATURE_OPTIONS}
        defaultValue={tag?.nature ?? "ESSENTIAL"}
        hint={NATURE_HINT}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" disabled={isPending}>
          {tag ? "Enregistrer" : "Créer le tag"}
        </Button>
        <Button type="button" size="lg" variant="ghost" onClick={onClose}>
          Annuler
        </Button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
