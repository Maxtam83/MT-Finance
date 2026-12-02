import { checkCustomPeriod, DEFAULT_PRESET, PERIOD_PRESETS, resolvePeriod } from "@/lib/dashboard/period";
import type { Period, PeriodPreset } from "@/lib/dashboard/period";
import { SCOPE_CHOICES } from "@/lib/dashboard/selection";
import type { ScopeChoice } from "@/lib/dashboard/selection";

/** Clé du `localStorage` qui retient les réglages du tableau de bord. */
export const DASHBOARD_FILTERS_KEY = "mt-finance:filtres-du-tableau-de-bord";

/** Bornes d'une liste relue : ce que le navigateur renvoie n'est jamais de confiance. */
const MAX_KEYS = 500;
const MAX_KEY_LENGTH = 64;

/** Réglages du tableau de bord conservés d'une visite à l'autre. */
export interface DashboardSettings {
  preset: PeriodPreset;
  /** Dates choisies à la main ; elles servent quand `preset` vaut `custom`. */
  custom: Period;
  scope: ScopeChoice;
  /** Comptes et tags décochés : ceux créés ensuite restent cochés. */
  excludedAccounts: string[];
  excludedTags: string[];
  /** Courbe de chaque compte en plus du solde total. */
  splitByAccount: boolean;
}

/** Réglages d'une première visite. */
export function defaultSettings(today: string): DashboardSettings {
  return {
    preset: DEFAULT_PRESET,
    custom: resolvePeriod(DEFAULT_PRESET, { from: today, to: today }, today),
    scope: "all",
    excludedAccounts: [],
    excludedTags: [],
    splitByAccount: false,
  };
}

/** Objet JSON lu, ou `null` si le texte n'en est pas un. */
function parseObject(raw: string | null): Record<string, unknown> | null {
  if (raw === null) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Liste de clés valides, sans doublon ; toute autre valeur donne une liste vide. */
function parseKeys(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const keys = value.filter(
    (key): key is string => typeof key === "string" && key !== "" && key.length <= MAX_KEY_LENGTH,
  );
  return [...new Set(keys)].slice(0, MAX_KEYS);
}

/** Dates relues, si elles forment encore une période acceptable. */
function parsePeriod(value: unknown, today: string): Period | null {
  if (typeof value !== "object" || value === null) return null;
  const { from, to } = value as Record<string, unknown>;
  if (typeof from !== "string" || typeof to !== "string") return null;
  return checkCustomPeriod({ from, to }, today) === null ? { from, to } : null;
}

/**
 * Relit les réglages enregistrés. Chaque champ illisible, ou devenu invalide, reprend
 * sa valeur par défaut sans emporter les autres.
 */
export function parseSettings(raw: string | null, today: string): DashboardSettings {
  const fallback = defaultSettings(today);
  const stored = parseObject(raw);
  if (stored === null) return fallback;

  const custom = parsePeriod(stored.custom, today);
  const preset = PERIOD_PRESETS.find((choice) => choice === stored.preset) ?? fallback.preset;
  const scope = SCOPE_CHOICES.find((choice) => choice === stored.scope) ?? fallback.scope;

  return {
    // Des dates personnalisées devenues invalides ne laissent aucune période à afficher.
    preset: preset === "custom" && custom === null ? fallback.preset : preset,
    custom: custom ?? fallback.custom,
    scope,
    excludedAccounts: parseKeys(stored.excludedAccounts),
    excludedTags: parseKeys(stored.excludedTags),
    splitByAccount: stored.splitByAccount === true,
  };
}
