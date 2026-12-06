/**
 * Monthly fee from distinct active price groups.
 * Most expensive group → monthlyPriceCents; every other → addOnPriceCents ?? monthlyPriceCents.
 */

export type PriceGroupInput = {
  id: string;
  monthlyPriceCents: number;
  addOnPriceCents: number | null;
  active?: boolean;
};

export type MonthlyFeeResult = {
  suggestedAmountCents: number;
  primaryGroupId: string | null;
  groupIds: string[];
  /** True when the athlete has modalities but none mapped to a price group. */
  missingPriceGroup: boolean;
};

/** Distinct groups by id; inactive groups ignored. */
export function distinctActiveGroups(groups: PriceGroupInput[]): PriceGroupInput[] {
  const byId = new Map<string, PriceGroupInput>();
  for (const g of groups) {
    if (g.active === false) continue;
    if (!byId.has(g.id)) byId.set(g.id, g);
  }
  return [...byId.values()];
}

export function calculateMonthlyFeeCents(
  groups: PriceGroupInput[],
  options?: { modalitiesWithoutGroup?: number },
): MonthlyFeeResult {
  const active = distinctActiveGroups(groups);
  const missingPriceGroup = (options?.modalitiesWithoutGroup ?? 0) > 0 && active.length === 0
    ? true
    : (options?.modalitiesWithoutGroup ?? 0) > 0;

  if (active.length === 0) {
    return {
      suggestedAmountCents: 0,
      primaryGroupId: null,
      groupIds: [],
      missingPriceGroup: (options?.modalitiesWithoutGroup ?? 0) > 0,
    };
  }

  const sorted = [...active].sort((a, b) => {
    if (b.monthlyPriceCents !== a.monthlyPriceCents) {
      return b.monthlyPriceCents - a.monthlyPriceCents;
    }
    return a.id.localeCompare(b.id);
  });
  const primary = sorted[0]!;
  let total = primary.monthlyPriceCents;
  for (const g of sorted.slice(1)) {
    total += g.addOnPriceCents ?? g.monthlyPriceCents;
  }

  return {
    suggestedAmountCents: total,
    primaryGroupId: primary.id,
    groupIds: sorted.map((g) => g.id),
    missingPriceGroup,
  };
}
