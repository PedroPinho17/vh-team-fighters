/** @vitest-environment jsdom */

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ClubAnalyticsPanel } from "./club-analytics";
import type { ClubAnalytics } from "@/lib/club-analytics";

const adminFetch = vi.fn();

vi.mock("@/lib/admin-api", () => ({
  adminFetch: (...args: unknown[]) => adminFetch(...args),
}));

const sample: ClubAnalytics = {
  months: 12,
  currentPeriod: "2026-03",
  kpis: {
    activeAthletes: 12,
    activeAthletesDelta: 2,
    revenueCollectedCents: 45000,
    onTimePaymentRate: 80,
    pendingOverdueCents: 7500,
  },
  athleteGrowth: [
    { period: "2026-02", newAthletes: 2, activeCumulative: 10 },
    { period: "2026-03", newAthletes: 3, activeCumulative: 12 },
  ],
  revenueBreakdown: [
    { period: "2026-02", paidCents: 20000, pendingCents: 0, overdueCents: 0 },
    { period: "2026-03", paidCents: 45000, pendingCents: 2000, overdueCents: 7500 },
  ],
  athletesByModality: [
    { name: "Boxe", count: 8, percent: 66.7 },
    { name: "Muay Thai", count: 4, percent: 33.3 },
  ],
  retention: {
    active: 12,
    suspended: 2,
    inactive: 4,
    enrollmentsConverted: 5,
    enrollmentsPending: 3,
  },
};

describe("ClubAnalyticsPanel", () => {
  beforeEach(() => {
    adminFetch.mockReset();
  });

  it("loads KPIs and switches the period", async () => {
    adminFetch.mockResolvedValue(sample);
    render(<ClubAnalyticsPanel />);

    await waitFor(() => expect(screen.getByText("Atletas ativos")).toBeTruthy());
    expect(screen.getByText("+2 vs. mês anterior")).toBeTruthy();
    expect(adminFetch).toHaveBeenCalledWith("/api/admin/analytics/club?months=12");

    fireEvent.click(screen.getByRole("button", { name: "Últimos 6 meses" }));
    await waitFor(() =>
      expect(adminFetch).toHaveBeenCalledWith("/api/admin/analytics/club?months=6"),
    );
  });

  it("shows an error state with retry", async () => {
    adminFetch.mockRejectedValueOnce(new Error("Falhou")).mockResolvedValueOnce(sample);
    render(<ClubAnalyticsPanel />);

    await waitFor(() => expect(screen.getByText("Falhou")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    await waitFor(() => expect(screen.getByText("Atletas ativos")).toBeTruthy());
  });
});
