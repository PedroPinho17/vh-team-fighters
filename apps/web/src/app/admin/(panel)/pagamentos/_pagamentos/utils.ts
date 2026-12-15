import type { ChargeKindFilter, ChargeRow, ChargeStatus } from "@/lib/billing";

/** Query string of the charges list for the current filters (without page / limit). */
export function chargesQueryString({
  period,
  kind,
  status,
  overdueOnly,
  search,
}: {
  period: string;
  kind: "" | ChargeKindFilter;
  status: "" | ChargeStatus;
  overdueOnly: boolean;
  search: string;
}): string {
  const params = new URLSearchParams();
  if (period.trim()) params.set("period", period.trim());
  if (kind) params.set("kind", kind);
  if (status) params.set("status", status);
  if (overdueOnly) params.set("overdueOnly", "true");
  if (search.trim()) params.set("search", search.trim());
  return params.toString();
}

/** Query string of the summary cards: only the period and the kind filter apply. */
export function chargesSummaryQuery(period: string, kind: "" | ChargeKindFilter): string {
  return new URLSearchParams({
    ...(period.trim() ? { period: period.trim() } : {}),
    ...(kind ? { kind } : {}),
  }).toString();
}

/** Another open registration charge of the same member, paid together with a monthly fee. */
export function findUnpaidRegistration(items: ChargeRow[], charge: ChargeRow): ChargeRow | null {
  return (
    items.find(
      (row) =>
        row.memberId === charge.memberId &&
        row.kind === "REGISTRATION" &&
        row.remainingCents > 0 &&
        row.id !== charge.id,
    ) ?? null
  );
}

/** What is still owed in the pay modal: the charge, plus the registration when included. */
export function payTotalCents(
  charge: ChargeRow | null,
  includeRegistration: boolean,
  registration: ChargeRow | null,
): number {
  if (!charge) return 0;
  let total = charge.remainingCents;
  if (includeRegistration && registration) {
    total += registration.remainingCents;
  }
  return total;
}
