/**
 * Pure builders for the public assistant context: concrete, self-describing entries so the
 * model can name the exact class or plan instead of "the plan that includes X".
 * Public data only (callers pass already-filtered rows).
 */

const WEEKDAY_PT: Record<string, string> = {
  MONDAY: "segunda-feira",
  TUESDAY: "terça-feira",
  WEDNESDAY: "quarta-feira",
  THURSDAY: "quinta-feira",
  FRIDAY: "sexta-feira",
  SATURDAY: "sábado",
  SUNDAY: "domingo",
};

export function weekdayLabel(day: string): string {
  return WEEKDAY_PT[day] ?? day;
}

export function periodicityLabel(billingCycle: string): string {
  if (billingCycle === "MONTHLY") return "mensal";
  if (billingCycle === "ANNUAL") return "anual";
  return billingCycle.toLowerCase();
}

export function eurosFromCents(cents: number): string {
  const whole = Math.trunc(cents / 100);
  const frac = String(Math.abs(cents % 100)).padStart(2, "0");
  return `${whole},${frac}`;
}

export function truncate(value: string, max: number): string {
  const t = value.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

export type SlotInput = {
  day: string;
  startTime: string;
  endTime: string;
  modality: string;
  level: string | null;
  note: string | null;
  slotModalities?: Array<{
    modalityId?: string;
    modality?: { name: string; published?: boolean } | null;
  }> | null;
};

/**
 * One entry per class: the class label, the catalogue modalities it covers, weekday in
 * words, times, level/note and the public coaches of those modalities.
 */
export function buildScheduleEntries(
  slots: SlotInput[],
  coachesByModalityId: Map<string, string[]> = new Map(),
): Array<Record<string, unknown>> {
  return slots.map((s) => {
    const linked = (s.slotModalities ?? []).filter(
      (sm) => sm.modality && sm.modality.published !== false,
    );
    const modalities = linked.length
      ? linked.map((sm) => sm.modality!.name)
      : [s.modality].filter((m) => m.trim().length > 0);
    const coaches = [
      ...new Set(linked.flatMap((sm) => coachesByModalityId.get(sm.modalityId ?? "") ?? [])),
    ];
    const entry: Record<string, unknown> = {
      className: s.modality,
      modalities,
      weekday: weekdayLabel(s.day),
      startTime: s.startTime,
      endTime: s.endTime,
    };
    if (s.level) entry.level = s.level;
    if (s.note) entry.note = s.note;
    if (coaches.length) entry.coaches = coaches;
    return entry;
  });
}

export type PlanInput = {
  name: string;
  description: string | null;
  billingCycle: string;
  amountCents: number;
};

/** Plan entry: name, price, periodicity and (when known) the modalities it includes. */
export function buildPlanEntry(
  plan: PlanInput,
  includedModalities?: string[],
): Record<string, unknown> {
  const entry: Record<string, unknown> = {
    name: plan.name,
    description: truncate(plan.description ?? "", 200),
    billingCycle: plan.billingCycle,
    periodicity: periodicityLabel(plan.billingCycle),
    priceEuros: eurosFromCents(plan.amountCents),
  };
  if (includedModalities?.length) entry.includedModalities = includedModalities;
  return entry;
}

/** Adds `includedInPlans` (plan names) to each modality that a plan lists. */
export function attachPlansToModalities(
  modalities: Array<Record<string, unknown>>,
  plans: Array<Record<string, unknown>>,
): Array<Record<string, unknown>> {
  return modalities.map((m) => {
    const names = plans
      .filter((p) => Array.isArray(p.includedModalities) && (p.includedModalities as string[]).includes(String(m.name)))
      .map((p) => String(p.name));
    return names.length ? { ...m, includedInPlans: names } : m;
  });
}