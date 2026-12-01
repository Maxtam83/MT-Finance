import { z } from "zod";
import { MIN_START_DATE } from "@/lib/accounts/constants";
import { OPERATION_DIRECTIONS } from "@/lib/dashboard/types";
import { HISTORY_MAX_ROWS, HISTORY_PAGE_SIZE } from "@/lib/transactions/constants";
import { idSchema } from "@/lib/validations/id";

/** Bien au-delà des comptes d'une personne : borne la taille d'une requête. */
export const MAX_FILTER_ACCOUNTS = 200;

const daySchema = z.iso.date().refine((day) => day >= MIN_START_DATE);

/** Détail d'une part de camembert. */
export const operationQuerySchema = z
  .object({
    from: daySchema,
    to: daySchema,
    accountIds: z.array(idSchema).min(1).max(MAX_FILTER_ACCOUNTS),
    tagId: idSchema.nullable(),
    direction: z.enum(OPERATION_DIRECTIONS),
    limit: z.number().int().min(HISTORY_PAGE_SIZE).max(HISTORY_MAX_ROWS),
  })
  .refine(({ from, to }) => from <= to);
