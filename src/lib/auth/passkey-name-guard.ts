import "server-only";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { passkeyNameSchema } from "@/lib/validations/passkey";

/**
 * Les routes de passkeys de Better-Auth acceptent un nom sans limite et sont
 * appelables directement : la règle des formulaires leur est appliquée aussi.
 */
export const passkeyNameGuard = createAuthMiddleware(async (ctx) => {
  if (!ctx.path?.startsWith("/passkey/")) return;

  const names: unknown[] = [ctx.body?.name, ctx.query?.name];
  for (const name of names) {
    if (name !== undefined && !passkeyNameSchema.safeParse(name).success) {
      throw new APIError("BAD_REQUEST", { message: "Nom de passkey invalide." });
    }
  }
});
