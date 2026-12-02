import { z } from "zod";
import {
  RULE_LABEL_MAX_LENGTH,
  RULE_PATTERN_MAX_LENGTH,
  RULE_PATTERN_MIN_LENGTH,
  RULE_PATTERNS_MAX_COUNT,
} from "@/lib/rules/constants";
import { normalizeForMatch } from "@/lib/rules/matching";
import { joinPatterns, splitPatterns } from "@/lib/rules/patterns";
import { idSchema } from "@/lib/validations/id";
import { singleLineText } from "@/lib/validations/text";

/** Un champ de formulaire laissé vide signifie « aucune valeur ». */
function emptyAsNull(value: unknown): unknown {
  return typeof value === "string" && value.trim() === "" ? null : value;
}

const optionalIdSchema = z.preprocess(emptyAsNull, idSchema.nullable());

const MISSING_PATTERN = "Indiquez un mot-clé.";

const keywordSchema = singleLineText(RULE_PATTERN_MAX_LENGTH, MISSING_PATTERN).refine(
  (keyword) => normalizeForMatch(keyword).length >= RULE_PATTERN_MIN_LENGTH,
  `Le mot-clé doit compter au moins ${RULE_PATTERN_MIN_LENGTH} caractères.`,
);

/**
 * Mots-clés saisis un par ligne. Le résultat est le texte enregistré : sans doublon
 * (« Mcdo » et « mcdo » comptent pour un seul), un mot-clé par ligne.
 */
const patternsSchema = z
  .string({ error: MISSING_PATTERN })
  .transform(splitPatterns)
  .pipe(
    z
      .array(keywordSchema)
      .min(1, MISSING_PATTERN)
      .max(
        RULE_PATTERNS_MAX_COUNT,
        `Une règle compte au plus ${RULE_PATTERNS_MAX_COUNT} mots-clés.`,
      ),
  )
  .transform((keywords) => {
    const seen = new Set<string>();
    return joinPatterns(
      keywords.filter((keyword) => {
        const key = normalizeForMatch(keyword);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }),
    );
  });

export const ruleFormSchema = z
  .object({
    pattern: patternsSchema,
    accountId: optionalIdSchema,
    tagId: optionalIdSchema,
    replacementLabel: z.preprocess(
      emptyAsNull,
      singleLineText(RULE_LABEL_MAX_LENGTH, "Indiquez un libellé.").nullable(),
    ),
    // Une case cochée envoie « on » ; décochée, elle n'envoie rien.
    isTransfer: z.preprocess((value) => value === "on", z.boolean()),
  })
  .refine(
    ({ tagId, replacementLabel, isTransfer }) =>
      tagId !== null || replacementLabel !== null || isTransfer,
    "Choisissez au moins une action : un tag, un libellé de substitution ou le virement interne.",
  );

export type RuleInput = z.infer<typeof ruleFormSchema>;

export const ruleIdSchema = z.object({
  ruleId: idSchema,
});

export const moveRuleSchema = z.object({
  ruleId: idSchema,
  direction: z.enum(["up", "down"], { error: "Sens de déplacement inconnu." }),
});

export type MoveDirection = z.infer<typeof moveRuleSchema>["direction"];

const UNKNOWN_RANK = "Rang inconnu.";

/** Rang visé par une règle déplacée, compté à partir de 1. */
export const moveRuleToSchema = z.object({
  ruleId: idSchema,
  position: z.coerce.number({ error: UNKNOWN_RANK }).int(UNKNOWN_RANK).min(1, UNKNOWN_RANK),
});
