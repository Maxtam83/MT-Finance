import { z } from "zod";
import {
  ACCOUNT_NAME_MAX_LENGTH,
  ACCOUNT_SCOPES,
  ACCOUNT_TYPES,
  LIQUID_ACCOUNT_TYPES,
  MIN_START_DATE,
} from "@/lib/accounts/constants";
import { todayIsoDay } from "@/lib/format";
import { parseAmountToCents } from "@/lib/money";
import { idSchema } from "@/lib/validations/id";
import { singleLineText } from "@/lib/validations/text";

// Le format AAAA-MM-JJ permet de comparer deux dates comme deux textes.
const startDateSchema = z.iso
  .date({ error: "Indiquez une date de départ valide." })
  .refine((day) => day >= MIN_START_DATE, "La date de départ est trop ancienne.")
  .refine((day) => day <= todayIsoDay(), "La date de départ ne peut pas être dans le futur.");

/** Champs d'un compte, convertis dans les unités de la base. */
export const accountFormSchema = z
  .object({
    name: singleLineText(ACCOUNT_NAME_MAX_LENGTH, "Donnez un nom au compte."),
    type: z.enum(ACCOUNT_TYPES, { error: "Choisissez un type de compte." }),
    scope: z.enum(ACCOUNT_SCOPES, { error: "Choisissez un périmètre." }),
    initialBalance: z.string({ error: "Indiquez le solde initial." }).trim(),
    initialBalanceDate: startDateSchema,
  })
  .transform(({ initialBalance, initialBalanceDate, ...account }, context) => {
    /** Signale une erreur sur le solde et interrompt la conversion. */
    const refuse = (message: string) => {
      context.addIssue({ code: "custom", path: ["initialBalance"], message });
      return z.NEVER;
    };

    const isEmpty = initialBalance === "";
    if (isEmpty && LIQUID_ACCOUNT_TYPES.includes(account.type)) {
      return refuse("Le solde initial est obligatoire pour ce type de compte.");
    }
    const cents = isEmpty ? 0 : parseAmountToCents(initialBalance);
    if (cents === null) return refuse("Solde initial illisible ou trop grand. Exemple : 1 234,56");

    return {
      ...account,
      initialBalance: cents,
      // Minuit UTC : le jour reste le même une fois affiché à l'heure de Paris.
      initialBalanceDate: new Date(`${initialBalanceDate}T00:00:00Z`),
    };
  });

export type AccountInput = z.infer<typeof accountFormSchema>;

export const accountIdSchema = z.object({
  accountId: idSchema,
});

export const deleteAccountSchema = z.object({
  accountId: idSchema,
  confirmation: z.string({ error: "Saisissez le nom du compte pour confirmer." }),
});
