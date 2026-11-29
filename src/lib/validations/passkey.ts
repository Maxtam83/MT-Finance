import { z } from "zod";
import { idSchema } from "@/lib/validations/id";

export const PASSKEY_NAME_MAX_LENGTH = 60;

/** Nom donné à une passkey ; il apparaît aussi dans le gestionnaire de mots de passe. */
export const passkeyNameSchema = z
  .string({ error: "Donnez un nom à la passkey." })
  .trim()
  .min(1, "Donnez un nom à la passkey.")
  .max(PASSKEY_NAME_MAX_LENGTH, `Le nom est limité à ${PASSKEY_NAME_MAX_LENGTH} caractères.`)
  .regex(/^\P{Cc}*$/u, "Le nom contient un caractère non autorisé.");

export const removePasskeySchema = z.object({
  passkeyId: idSchema,
});

export const renamePasskeySchema = z.object({
  passkeyId: idSchema,
  name: passkeyNameSchema,
});
