import "server-only";
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";
import { getEnv } from "@/lib/env";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
/** Format attendu : ivHex:authTagHex:cipherTextHex (texte chiffré éventuellement vide). */
const PAYLOAD_PATTERN = /^([0-9a-f]{24}):([0-9a-f]{32}):((?:[0-9a-f]{2})*)$/i;
const IMPORT_HASH_CONTEXT = "mt-finance:import-hash:v1";
const IMPORT_PLAN_CONTEXT = "mt-finance:import-plan:v1";

/** Clé AES-256 décodée depuis l'environnement. */
function getEncryptionKey(): Buffer {
  return Buffer.from(getEnv().ENCRYPTION_KEY, "hex");
}

/** Chiffre un texte au format `ivHex:authTagHex:cipherTextHex`. */
export function encrypt(plainText: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, getEncryptionKey(), iv, {
    authTagLength: AUTH_TAG_BYTES,
  });
  const cipherText = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);

  return [iv, cipher.getAuthTag(), cipherText].map((part) => part.toString("hex")).join(":");
}

/** Lève une erreur si la donnée est mal formée, altérée ou chiffrée avec une autre clé. */
export function decrypt(encryptedText: string): string {
  const match = PAYLOAD_PATTERN.exec(encryptedText);
  if (!match) {
    throw new Error("Format de donnée chiffrée invalide.");
  }
  const [, ivHex = "", authTagHex = "", cipherTextHex = ""] = match;

  const decipher = createDecipheriv(ALGORITHM, getEncryptionKey(), Buffer.from(ivHex, "hex"), {
    // Impose une étiquette complète : une étiquette tronquée est refusée.
    authTagLength: AUTH_TAG_BYTES,
  });
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));

  return Buffer.concat([
    decipher.update(Buffer.from(cipherTextHex, "hex")),
    decipher.final(),
  ]).toString("utf8");
}

/** Déchiffre sans lever d'erreur ; `null` si la donnée est illisible. */
export function tryDecrypt(encryptedText: string): string | null {
  try {
    return decrypt(encryptedText);
  } catch {
    return null;
  }
}

/** HMAC-SHA256 d'un couple de valeurs, avec une sous-clé propre à un usage. */
function sign(context: string, accountId: string, value: string): string {
  // Sous-clé dérivée de ENCRYPTION_KEY : la clé AES n'est jamais réutilisée pour le HMAC.
  const hmacKey = Buffer.from(hkdfSync("sha256", getEncryptionKey(), Buffer.alloc(0), context, 32));

  // La sérialisation JSON évite que ("ab", "c") et ("a", "bc") donnent la même empreinte.
  return createHmac("sha256", hmacKey)
    .update(JSON.stringify([accountId, value]))
    .digest("hex");
}

/**
 * Empreinte déterministe d'une opération importée, pour ne pas l'importer deux
 * fois sans conserver l'identifiant bancaire en clair.
 */
export function hashImportId(accountId: string, rawId: string): string {
  return sign(IMPORT_HASH_CONTEXT, accountId, rawId);
}

/**
 * Signature d'un récapitulatif d'import. Avec une clé du serveur, elle ne permet
 * pas de deviner ce qu'elle résume.
 */
export function signImportPlan(accountId: string, plan: string): string {
  return sign(IMPORT_PLAN_CONTEXT, accountId, plan);
}
