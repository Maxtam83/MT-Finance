"use client";

import { useMemo } from "react";
import { useStoredText } from "@/hooks/use-stored-flag";
import { resolvePeriod } from "@/lib/dashboard/period";
import type { Period, PeriodPreset } from "@/lib/dashboard/period";
import {
  excludedForScope,
  matchScope,
  toggleKey,
  UNCATEGORIZED_KEY,
  UNCATEGORIZED_LABEL,
} from "@/lib/dashboard/selection";
import type { ScopeChoice } from "@/lib/dashboard/selection";
import { DASHBOARD_FILTERS_KEY, parseSettings } from "@/lib/dashboard/stored-filters";
import type { DashboardSettings } from "@/lib/dashboard/stored-filters";
import type { DashboardData } from "@/lib/dashboard/types";

/** Une case d'un filtre. */
export interface FilterOption {
  key: string;
  label: string;
  /** Précision affichée sous le nom, par exemple « Compte joint ». */
  hint?: string;
  /** Pastille d'un tag ; `null` donne la pastille grise « Non catégorisé ». */
  color?: string | null;
}

/** Un filtre à cases : ses choix, ceux qui sont cochés et de quoi les changer. */
export interface CheckFilter {
  options: FilterOption[];
  checkedKeys: ReadonlySet<string>;
  toggle: (key: string) => void;
  setAll: (isChecked: boolean) => void;
}

/**
 * Réglages du tableau de bord. Ils sont mémorisés dans le navigateur (jamais dans
 * l'adresse) et retrouvés à la visite suivante ; tout est recalculé à chaque
 * changement. Le serveur et la première image affichent les réglages par défaut.
 */
export function useDashboardFilters(data: DashboardData, today: string) {
  const [raw, store] = useStoredText(DASHBOARD_FILTERS_KEY);
  const { preset, custom, scope: preferredScope, excludedAccounts, excludedTags, splitByAccount } =
    useMemo(() => parseSettings(raw, today), [raw, today]);

  /** Change des réglages à partir des plus récents, même enregistrés à l'instant. */
  function update(change: (current: DashboardSettings) => Partial<DashboardSettings>) {
    store((current) => {
      const settings = parseSettings(current, today);
      return JSON.stringify({ ...settings, ...change(settings) });
    });
  }

  const accountKeys = data.accounts.map((account) => account.id);
  const tagOptions: FilterOption[] = [
    ...data.tags.map((tag) => ({
      key: tag.id,
      label: tag.name,
      color: tag.color,
      ...(tag.isShared ? { hint: "Tag d'un compte joint" } : {}),
    })),
    { key: UNCATEGORIZED_KEY, label: UNCATEGORIZED_LABEL, color: null },
  ];
  const excludedTagKeys = new Set(excludedTags);

  const accountFilter: CheckFilter = {
    options: data.accounts.map((account) => ({
      key: account.id,
      label: account.name,
      ...(account.isShared ? { hint: "Compte joint" } : {}),
    })),
    checkedKeys: new Set(accountKeys.filter((key) => !excludedAccounts.includes(key))),
    toggle: (key) =>
      update((current) => ({ excludedAccounts: toggleKey(current.excludedAccounts, key) })),
    setAll: (isChecked) => update(() => ({ excludedAccounts: isChecked ? [] : accountKeys })),
  };
  const tagFilter: CheckFilter = {
    options: tagOptions,
    checkedKeys: new Set(
      tagOptions.map((option) => option.key).filter((key) => !excludedTagKeys.has(key)),
    ),
    toggle: (key) => update((current) => ({ excludedTags: toggleKey(current.excludedTags, key) })),
    setAll: (isChecked) =>
      update(() => ({ excludedTags: isChecked ? [] : tagOptions.map(({ key }) => key) })),
  };

  return {
    preset,
    custom,
    period: resolvePeriod(preset, custom, today),
    choosePreset: (choice: PeriodPreset) => update(() => ({ preset: choice })),
    /** Applique des dates choisies, déjà vérifiées. */
    applyCustom: (period: Period) => update(() => ({ custom: period, preset: "custom" })),
    /** Sans compte au périmètre professionnel, la bascule n'a rien à départager. */
    hasProAccount: data.accounts.some((account) => account.scope === "PRO"),
    scope: matchScope(data.accounts, excludedAccounts, preferredScope),
    /** Coche les comptes du périmètre et décoche les autres. */
    chooseScope: (scope: ScopeChoice) =>
      update(() => ({ scope, excludedAccounts: excludedForScope(data.accounts, scope) })),
    /** Courbe de chaque compte en plus du solde total. */
    splitByAccount,
    setSplitByAccount: (isSplit: boolean) => update(() => ({ splitByAccount: isSplit })),
    accountFilter,
    tagFilter,
    selectedAccounts: data.accounts.filter((account) => accountFilter.checkedKeys.has(account.id)),
    excludedTagKeys,
    /** Un tag supprimé depuis ne compte plus comme un filtre. */
    isTagFiltered: tagFilter.checkedKeys.size < tagOptions.length,
  };
}

export type DashboardFilters = ReturnType<typeof useDashboardFilters>;
