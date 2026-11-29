import { z } from "zod";

/** Texte saisi sur une ligne : obligatoire, borné et sans caractère de contrôle. */
export function singleLineText(maxLength: number, requiredMessage: string) {
  return z
    .string({ error: requiredMessage })
    .trim()
    .min(1, requiredMessage)
    .max(maxLength, `La saisie est limitée à ${maxLength} caractères.`)
    .regex(/^\P{Cc}*$/u, "La saisie contient un caractère non autorisé.");
}
