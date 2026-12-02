import { z } from "zod";
import { MIN_START_DATE } from "@/lib/accounts/constants";
import { todayIsoDay } from "@/lib/format";
import { parseAmountToCents } from "@/lib/money";
import {
  HISTORY_MAX_ROWS,
  HISTORY_PAGE_SIZE,
  HISTORY_STATUSES,
  REMOVAL_MODES,
  TRANSACTION_LABEL_MAX_LENGTH,
  TRANSACTION_TYPES,
} from "@/lib/transactions/constants";
import { idSchema } from "@/lib/validations/id";
import { singleLineText } from "@/lib/validations/text";

/** Un champ de formulaire absent ou vide signifie « aucune valeur ». */
function emptyAsNull(value: unknown): unknown {
  return value === undefined || (typeof value === "string" && value.trim() === "") ? null : value;
}

const optionalIdSchema = z.preprocess(emptyAsNull, idSchema.nullable());

/** Minuit UTC : le jour reste le même une fois affiché à l'heure de Paris. */
function toDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

const daySchema = z.iso
  .date({ error: "Indiquez une date valide." })
  .refine((day) => day >= MIN_START_DATE, "La date est trop ancienne.")
  .refine((day) => day <= todayIsoDay(), "La date ne peut pas être dans le futur.")
  .transform(toDate);

const AMOUNT_REQUIRED = "Indiquez un montant positif, par exemple 12,50.";

// Le montant se saisit toujours positif : le signe vient du type de mouvement.
const amountSchema = z.string({ error: AMOUNT_REQUIRED }).transform((input, context) => {
  const cents = parseAmountToCents(input);
  if (cents === null || cents <= 0) {
    context.addIssue({ code: "custom", message: AMOUNT_REQUIRED });
    return z.NEVER;
  }
  return cents;
});

const typeSchema = z.enum(TRANSACTION_TYPES, { error: "Choisissez un type de mouvement." });

export const transactionFormSchema = z
  .object({
    accountId: idSchema,
    type: typeSchema,
    amount: amountSchema,
    date: daySchema,
    label: singleLineText(TRANSACTION_LABEL_MAX_LENGTH, "Indiquez un libellé."),
    tagId: optionalIdSchema,
    destinationId: optionalIdSchema,
  })
  // Hors virement, une destination envoyée par le formulaire est ignorée.
  .transform((input) => ({
    ...input,
    destinationId: input.type === "INTERNAL_TRANSFER" ? input.destinationId : null,
  }))
  .refine(
    ({ accountId, destinationId }) => destinationId !== accountId,
    "Choisissez un compte de destination différent.",
  );

export type TransactionInput = z.infer<typeof transactionFormSchema>;

export const transactionIdSchema = z.object({ transactionId: idSchema });

const RELOAD = "Opération à recharger.";

export const transactionEditSchema = z.object({
  amount: amountSchema,
  date: daySchema,
  type: typeSchema,
  customLabel: z.preprocess(
    emptyAsNull,
    singleLineText(TRANSACTION_LABEL_MAX_LENGTH, "Indiquez un libellé.").nullable(),
  ),
  tagId: optionalIdSchema,
  version: z.string({ error: RELOAD }).max(40, RELOAD),
  confirmUnlink: z.preprocess((value) => value === "on", z.boolean()),
});

export type TransactionEditInput = z.infer<typeof transactionEditSchema>;

export const transactionRemovalSchema = z.object({
  transactionId: idSchema,
  mode: z.enum(REMOVAL_MODES, { error: "Choisissez entre masquer et supprimer." }),
});

const SELECTION_REQUIRED = "Sélectionnez au moins une opération.";

/** Opérations visées par une action en lot : un compte, sans doublon. */
const bulkTargetShape = {
  accountId: idSchema,
  transactionIds: z
    .array(idSchema, { error: SELECTION_REQUIRED })
    .min(1, SELECTION_REQUIRED)
    .max(HISTORY_MAX_ROWS, "Trop d'opérations sélectionnées.")
    .transform((ids) => [...new Set(ids)]),
};

export const bulkTransactionSchema = z.discriminatedUnion(
  "operation",
  [
    // Un tag vide retire le tag, un libellé vide retire le libellé de substitution.
    z.object({ ...bulkTargetShape, operation: z.literal("tag"), tagId: optionalIdSchema }),
    z.object({
      ...bulkTargetShape,
      operation: z.literal("label"),
      customLabel: z.preprocess(
        emptyAsNull,
        singleLineText(TRANSACTION_LABEL_MAX_LENGTH, "Indiquez un libellé.").nullable(),
      ),
    }),
    z.object({
      ...bulkTargetShape,
      operation: z.literal("delete"),
      mode: z.enum(REMOVAL_MODES, { error: "Choisissez entre masquer et supprimer." }),
    }),
  ],
  { error: "Action en lot inconnue." },
);

export type BulkTransactionInput = z.infer<typeof bulkTransactionSchema>;

// Une borne de filtre peut être ancienne ou future, contrairement à une saisie.
const boundSchema = z.preprocess(
  emptyAsNull,
  z.iso.date({ error: "Indiquez une date valide." }).transform(toDate).nullable(),
);

export const historyFilterSchema = z.object({
  accountId: idSchema,
  from: boundSchema,
  to: boundSchema,
  tagId: optionalIdSchema,
  status: z.enum(HISTORY_STATUSES, { error: "Filtre de statut inconnu." }),
  search: z.string().max(TRANSACTION_LABEL_MAX_LENGTH, "Recherche trop longue."),
  limit: z.number().int().min(HISTORY_PAGE_SIZE).max(HISTORY_MAX_ROWS),
});

export type HistoryFilters = z.infer<typeof historyFilterSchema>;
/** Filtres tels que la page les envoie : les dates y sont au format AAAA-MM-JJ. */
export interface HistoryQuery {
  accountId: string;
  from: string;
  to: string;
  tagId: string;
  status: string;
  search: string;
  limit: number;
}
