"use client";

import { useBillingSettingsData } from "./use-billing-settings-data";
import { useBillingRules } from "./use-billing-rules";
import { usePriceGroups } from "./use-price-groups";

/** State and actions of Definições › Pagamentos; the parts in this folder render it. */
export function useDefinicoesPagamentos() {
  const base = useBillingSettingsData();
  return {
    ...base,
    ...useBillingRules(base),
    ...usePriceGroups(base),
  };
}

export type DefinicoesPagamentosState = ReturnType<typeof useDefinicoesPagamentos>;
