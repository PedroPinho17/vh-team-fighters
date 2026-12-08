"use client";

import { useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin-api";
import type { AdminPlan } from "@/lib/billing";
import { formatEuroDisplay } from "@/lib/billing-ui";
import { FieldLabel } from "@/components/ui/field";

export type TrainingPlanOption = Pick<AdminPlan, "id" | "name" | "amountCents">;

/** Plans an athlete can get: active, monthly TRAINING plans (same rule as the API). */
export function usableTrainingPlans(plans: AdminPlan[]): TrainingPlanOption[] {
  return plans
    .filter((p) => p.kind === "TRAINING" && p.active && p.billingCycle === "MONTHLY")
    .map((p) => ({ id: p.id, name: p.name, amountCents: p.amountCents }));
}

/** Active monthly training plans, loaded only while the «plans» module is on. */
export function useTrainingPlans(enabled: boolean): TrainingPlanOption[] {
  const [plans, setPlans] = useState<TrainingPlanOption[]>([]);
  useEffect(() => {
    if (!enabled) {
      setPlans([]);
      return;
    }
    let cancelled = false;
    adminFetch<AdminPlan[]>("/api/admin/plans?kind=TRAINING&active=true")
      .then((rows) => {
        if (!cancelled) setPlans(usableTrainingPlans(rows));
      })
      .catch(() => {
        if (!cancelled) setPlans([]);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return plans;
}

/**
 * «Plano (opcional)» of an athlete (module «plans»). Empty = the fee comes from the
 * modalities; a fee typed by hand still wins over the plan. A current plan that has since
 * been deactivated stays selectable so an edit does not drop it by accident.
 */
export function TrainingPlanSelect({
  id,
  value,
  onChange,
  plans,
}: {
  id: string;
  value: string;
  onChange: (planId: string) => void;
  plans: TrainingPlanOption[];
}) {
  const missing = value && !plans.some((p) => p.id === value);
  return (
    <div className="space-y-1">
      <FieldLabel htmlFor={id}>Plano (opcional)</FieldLabel>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={`${id}-hint`}
        className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 sm:max-w-sm"
      >
        <option value="">Sem plano (preço das modalidades)</option>
        {plans.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} · {formatEuroDisplay(p.amountCents)}/mês
          </option>
        ))}
        {missing && <option value={value}>Plano atual (inativo)</option>}
      </select>
      <p id={`${id}-hint`} className="text-xs text-muted">
        O preço do plano substitui o das modalidades. Uma mensalidade definida à mão vale mais do que o plano.
      </p>
    </div>
  );
}
