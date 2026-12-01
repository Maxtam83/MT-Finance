"use client";

import { useState } from "react";
import { DEFAULT_PRESET, resolvePeriod } from "@/lib/dashboard/period";
import type { Period, PeriodPreset } from "@/lib/dashboard/period";
import {
  excludedForScope,
  matchScope,
  toggleKey,
  UNCATEGORIZED_KEY,
  UNCATEGORIZED_LABEL,
} from "@/lib/dashboard/selection";
import type { ScopeChoice } from "@/lib/dashboard/selection";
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
 * Réglages du tableau de bord. Ils vivent dans la page, jamais dans l'adresse, et
 * tout est recalculé dans le navigateur à chaque changement.
 */
export function useDashboardFilters(data: DashboardData, today: string) {
  const [preset, setPreset] = useState<PeriodPreset>(DEFAULT_PRESET);
  const [custom, setCustom] = useState<Period>(() =>
    resolvePeriod(DEFAULT_PRESET, { from: today, to: today }, today),
  );
  const [preferredScope, setPreferredScope] = useState<ScopeChoice>("all");
  const [excludedAccounts, setExcludedAccounts] = useState<string[]>([]);
  const [excludedTags, setExcludedTags] = useState<string[]>([]);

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
    toggle: (key) => setExcludedAccounts((current) => toggleKey(current, key)),
    setAll: (isChecked) => setExcludedAccounts(isChecked ? [] : accountKeys),
  };
  const tagFilter: CheckFilter = {
    options: tagOptions,
    checkedKeys: new Set(
      tagOptions.map((option) => option.key).filter((key) => !excludedTagKeys.has(key)),
    ),
    toggle: (key) => setExcludedTags((current) => toggleKey(current, key)),
    setAll: (isChecked) => setExcludedTags(isChecked ? [] : tagOptions.map(({ key }) => key)),
  };

  return {
    preset,
    custom,
    period: resolvePeriod(preset, custom, today),
    choosePreset: setPreset,
    /** Applique des dates choisies, déjà vérifiées. */
    applyCustom(period: Period) {
      setCustom(period);
      setPreset("custom");
    },
    /** Sans compte au périmètre professionnel, la bascule n'a rien à départager. */
    hasProAccount: data.accounts.some((account) => account.scope === "PRO"),
    scope: matchScope(data.accounts, excludedAccounts, preferredScope),
    /** Coche les comptes du périmètre et décoche les autres. */
    chooseScope(scope: ScopeChoice) {
      setPreferredScope(scope);
      setExcludedAccounts(excludedForScope(data.accounts, scope));
    },
    accountFilter,
    tagFilter,
    selectedAccounts: data.accounts.filter((account) => accountFilter.checkedKeys.has(account.id)),
    excludedTagKeys,
    /** Un tag supprimé depuis ne compte plus comme un filtre. */
    isTagFiltered: tagFilter.checkedKeys.size < tagOptions.length,
  };
}

export type DashboardFilters = ReturnType<typeof useDashboardFilters>;
