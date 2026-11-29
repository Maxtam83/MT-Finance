import { describe, expect, test } from "vitest";
import { describeDevice } from "@/lib/passkeys/device-label";
import { getPasskeyProvider } from "@/lib/passkeys/providers";
import { passkeyNameSchema } from "@/lib/validations/passkey";

const CHROMIUM = "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";
const WEBKIT = "AppleWebKit/605.1.15 (KHTML, like Gecko)";

describe("gestionnaire de passkeys", () => {
  test.each([
    ["08987058-cadc-4b81-b6e1-30de50dcbe96", "Windows Hello"],
    ["FBFC3007-154E-4ECC-8C0B-6E020557D7BD", "Mots de passe Apple"],
    ["00000000-0000-0000-0000-000000000000", null],
    ["toString", null],
    [null, null],
  ])("reconnaît %s", (aaguid, expected) => {
    expect(getPasskeyProvider(aaguid)).toBe(expected);
  });
});

describe("nom tiré du navigateur", () => {
  test.each([
    [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROMIUM}`, "Chrome sur Windows"],
    [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROMIUM} Edg/140.0`, "Edge sur Windows"],
    [`Mozilla/5.0 (Linux; Android 15) ${CHROMIUM} OPR/90.0`, "Opera sur Android"],
    [`Mozilla/5.0 (Linux; Android 15) SamsungBrowser/28.0 ${CHROMIUM}`, "Samsung Internet sur Android"],
    [`Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) ${WEBKIT} Version/18.0 Safari/604.1`, "Safari sur iPhone"],
    [`Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) ${WEBKIT} CriOS/140.0 Safari/604.1`, "Chrome sur iPad"],
    [`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${WEBKIT} Version/18.0 Safari/605.1.15`, "Safari sur Mac"],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0", "Firefox sur Linux"],
    [`Mozilla/5.0 (X11; CrOS x86_64) ${CHROMIUM}`, "Chrome sur ChromeOS"],
    ["Firefox/140.0", "Firefox"],
    ["Mozilla/5.0 (Windows NT 10.0)", "Windows"],
    ["inconnu", null],
  ])("décrit %s", (userAgent, expected) => {
    expect(describeDevice(userAgent)).toBe(expected);
  });
});

describe("règle du nom", () => {
  test("accepte les accents et retire les espaces autour", () => {
    expect(passkeyNameSchema.parse("  Clé de l'été 🔑 ")).toBe("Clé de l'été 🔑");
  });

  test.each(["", "   ", "a".repeat(61), "ligne\nsuivante", 12])("refuse %j", (name) => {
    expect(passkeyNameSchema.safeParse(name).success).toBe(false);
  });
});
