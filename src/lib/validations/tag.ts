import { z } from "zod";
import { TAG_COLOR_PATTERN, TAG_NAME_MAX_LENGTH, TAG_NATURES } from "@/lib/tags/constants";
import { idSchema } from "@/lib/validations/id";
import { singleLineText } from "@/lib/validations/text";

export const tagFormSchema = z.object({
  name: singleLineText(TAG_NAME_MAX_LENGTH, "Donnez un nom au tag."),
  // La couleur finit dans un style : seul un code hexadécimal complet est accepté.
  color: z
    .string({ error: "Choisissez une couleur." })
    .trim()
    .regex(TAG_COLOR_PATTERN, "La couleur doit être un code comme #1085ec.")
    .toLowerCase(),
  nature: z.enum(TAG_NATURES, { error: "Choisissez la nature du tag." }),
});

export type TagInput = z.infer<typeof tagFormSchema>;

export const tagIdSchema = z.object({
  tagId: idSchema,
});
