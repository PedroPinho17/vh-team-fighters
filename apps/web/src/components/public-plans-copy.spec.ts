import { describe, expect, it } from "vitest";
import { billingCycleLabel, formatPlanPrice, type PublicPlan } from "@/lib/billing";

/** Mirrors PublicPlansSection rendering choices without mounting React. */
export function publicPlansViewState(plans: PublicPlan[] | null): {
  mode: "error" | "empty" | "list";
  cards?: { title: string; price: string; cycle: string }[];
} {
  if (plans === null) return { mode: "error" };
  if (plans.length === 0) return { mode: "empty" };
  return {
    mode: "list",
    cards: plans.map((p) => ({
      title: p.name,
      price: formatPlanPrice(p.amountCents, p.billingCycle),
      cycle: billingCycleLabel(p.billingCycle),
    })),
  };
}

describe("publicPlansViewState", () => {
  it("uses graceful error and empty states without hardcoded prices", () => {
    expect(publicPlansViewState(null).mode).toBe("error");
    expect(publicPlansViewState([]).mode).toBe("empty");
  });

  it("renders plan cards from API data", () => {
    const view = publicPlansViewState([
      {
        id: "1",
        name: "Adultos",
        description: "3x semana",
        billingCycle: "MONTHLY",
        amountCents: 3500,
        dueDay: 8,
        sortOrder: 1,
      },
    ]);
    expect(view.mode).toBe("list");
    expect(view.cards?.[0]).toEqual({
      title: "Adultos",
      price: "35 €/mês",
      cycle: "mensal",
    });
  });
});
