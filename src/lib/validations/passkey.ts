import { z } from "zod";
import { idSchema } from "@/lib/validations/id";

export const removePasskeySchema = z.object({
  passkeyId: idSchema,
});
