import { z } from "zod";
import { MIN_START_DATE } from "@/lib/accounts/constants";
import { todayIsoDay } from "@/lib/format";
import {
  MAX_BANK_ID_LENGTH,
  MAX_FUTURE_DAYS,
  MAX_IMPORT_LABEL_LENGTH,
  MAX_IMPORT_LINES,
  STATEMENT_SOURCES,
} from "@/lib/import/constants";
import { plausiblePurchaseDate } from "@/lib/import/fields";
import { MAX_AMOUNT_CENTS } from "@/lib/money";
import { idSchema } from "@/lib/validations/id";
import { singleLineText } from "@/lib/validations/text";

/*
 * Les lignes viennent du navigateur : le serveur ne suppose rien de la lecture
 * faite là-bas et revérifie chaque valeur.
 */

const DAY_IN_MS = 86_400_000;

/** Dernière date bancaire acceptée. */
function latestDay(): string {
  return todayIsoDay(new Date(Date.now() + MAX_FUTURE_DAYS * DAY_IN_MS));
}

const amountSchema = z
  .int()
  .min(-MAX_AMOUNT_CENTS)
  .max(MAX_AMOUNT_CENTS)
  .refine((amount) => amount !== 0);

const lineSchema = z
  .object({
    date: z.iso
      .date()
      .refine((day) => day >= MIN_START_DATE)
      .refine((day) => day <= latestDay()),
    purchaseDate: z.iso.date().nullable(),
    amount: amountSchema,
    label: singleLineText(MAX_IMPORT_LABEL_LENGTH, "Libellé manquant."),
    bankId: singleLineText(MAX_BANK_ID_LENGTH, "Identifiant bancaire vide.").nullable(),
    stamp: z
      .object({
        completedAt: z.string().regex(/^[0-9TZ :./+-]{8,35}$/),
        balance: z.int().nullable(),
      })
      .nullable(),
  })
  .refine(
    ({ date, purchaseDate }) =>
      purchaseDate === null || plausiblePurchaseDate(purchaseDate, date) !== null,
    { path: ["purchaseDate"] },
  );

export const importRequestSchema = z.object({
  accountId: idSchema,
  source: z.enum(STATEMENT_SOURCES),
  lines: z.array(lineSchema).min(1).max(MAX_IMPORT_LINES),
});

export type ImportRequest = z.infer<typeof importRequestSchema>;

const indexSchema = z
  .int()
  .min(0)
  .max(MAX_IMPORT_LINES - 1);

export const importCommitSchema = importRequestSchema.extend({
  digest: z.string().regex(/^[0-9a-f]{64}$/),
  decisions: z
    .array(
      z.discriminatedUnion("action", [
        z.object({ index: indexSchema, action: z.literal("create") }),
        z.object({ index: indexSchema, action: z.literal("merge"), manualId: idSchema }),
      ]),
    )
    .max(MAX_IMPORT_LINES),
});

export type ImportCommit = z.infer<typeof importCommitSchema>;

/** Message d'un envoi refusé, qui désigne la ligne en cause quand il y en a une. */
export function describeImportError(error: z.ZodError): string {
  // Une erreur de validation compte toujours au moins un problème.
  const [field, index] = error.issues[0]!.path;
  if (field === "lines" && typeof index === "number") {
    return `Relevé refusé : l'opération ${index + 1} contient une valeur invalide.`;
  }
  if (field === "lines") {
    return `Relevé refusé : il doit compter de 1 à ${MAX_IMPORT_LINES} opérations.`;
  }
  return "Demande d'import invalide : choisissez de nouveau le compte et le fichier.";
}
