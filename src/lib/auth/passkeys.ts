import "server-only";
import { getPasskeyProvider } from "@/lib/passkeys/providers";
import { prisma } from "@/lib/prisma";

/** Ce que l'écran montre d'une passkey : ni clé publique ni identifiant de la clé. */
export interface PasskeySummary {
  id: string;
  name: string | null;
  /** Gestionnaire qui garde la passkey, s'il est reconnu. */
  provider: string | null;
  createdAt: Date | null;
  /** Vrai si le fournisseur la recopie sur d'autres appareils. */
  backedUp: boolean;
}

/** Passkeys de la personne désignée, de la plus ancienne à la plus récente. */
export async function listPasskeys(userId: string): Promise<PasskeySummary[]> {
  const passkeys = await prisma.passkey.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, aaguid: true, createdAt: true, backedUp: true },
  });
  return passkeys.map(({ aaguid, ...passkey }) => ({
    ...passkey,
    provider: getPasskeyProvider(aaguid),
  }));
}
