/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AdminPlan } from "@/lib/billing";
import { TrainingPlanSelect, usableTrainingPlans } from "./training-plan-select";

afterEach(() => cleanup());

const plan = (p: Partial<AdminPlan>) =>
  ({ id: "p", name: "P", kind: "TRAINING", active: true, billingCycle: "MONTHLY", amountCents: 3000, ...p }) as AdminPlan;

describe("usableTrainingPlans", () => {
  it("keeps only active monthly TRAINING plans (same rule as billing)", () => {
    const rows = [
      plan({ id: "ok" }),
      plan({ id: "inactive", active: false }),
      plan({ id: "yearly", billingCycle: "ANNUAL" }),
      plan({ id: "quota", kind: "MEMBERSHIP" }),
    ];
    expect(usableTrainingPlans(rows).map((p) => p.id)).toEqual(["ok"]);
  });
});

describe("TrainingPlanSelect", () => {
  it("explains the precedence and reports the choice", () => {
    const onChange = vi.fn();
    render(<TrainingPlanSelect id="tp" value="" onChange={onChange} plans={[{ id: "m", name: "Mensal", amountCents: 2800 }]} />);
    const select = screen.getByLabelText("Plano (opcional)");
    expect(select.getAttribute("aria-describedby")).toBe("tp-hint");
    expect(screen.getByText(/Uma mensalidade definida à mão vale mais do que o plano/)).toBeTruthy();
    fireEvent.change(select, { target: { value: "m" } });
    expect(onChange).toHaveBeenCalledWith("m");
  });

  it("keeps a current plan that was deactivated so an edit does not drop it", () => {
    render(<TrainingPlanSelect id="tp" value="gone" onChange={() => {}} plans={[]} />);
    const select = screen.getByLabelText("Plano (opcional)") as HTMLSelectElement;
    expect(select.value).toBe("gone");
    expect(screen.getByRole("option", { name: "Plano atual (inativo)" })).toBeTruthy();
  });
});
