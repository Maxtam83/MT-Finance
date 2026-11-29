// L'ordre compte : plusieurs navigateurs se déclarent aussi « Chrome » ou « Safari ».
const BROWSERS: readonly (readonly [RegExp, string])[] = [
  [/Edg(A|iOS)?\//, "Edge"],
  [/OPR\//, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
];

// L'iPhone se déclare « like Mac OS X » et Android « Linux » : ils passent en premier.
const SYSTEMS: readonly (readonly [RegExp, string])[] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/Macintosh/, "Mac"],
  [/CrOS/, "ChromeOS"],
  [/Linux/, "Linux"],
];

/** Premier nom dont le motif figure dans la signature du navigateur. */
function match(table: readonly (readonly [RegExp, string])[], userAgent: string): string | null {
  return table.find(([pattern]) => pattern.test(userAgent))?.[1] ?? null;
}

/**
 * Nom proposé à défaut de saisie, par exemple « Chrome sur Windows ». Il décrit le
 * navigateur qui a lancé l'ajout, pas forcément l'appareil qui garde la passkey.
 */
export function describeDevice(userAgent: string): string | null {
  const browser = match(BROWSERS, userAgent);
  const system = match(SYSTEMS, userAgent);
  if (browser && system) return `${browser} sur ${system}`;
  return browser ?? system;
}
