import "server-only";
import { prisma } from "@/lib/prisma";

/**
 * Nombre de sessions encore valides de la personne, en plus de celle qui
 * consulte la page. Les sessions expirées ne donnent plus aucun accès.
 */
export async function countOtherSessions(userId: string, now: Date = new Date()): Promise<number> {
  const active = await prisma.session.count({ where: { userId, expiresAt: { gt: now } } });
  return Math.max(0, active - 1);
}
