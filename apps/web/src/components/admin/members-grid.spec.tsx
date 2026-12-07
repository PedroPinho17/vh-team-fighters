/** @vitest-environment jsdom */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MemberDetailRecentPayments } from "./members-grid";

afterEach(() => {
  cleanup();
});

describe("MemberDetailRecentPayments", () => {
  it("renders an empty state when recentPayments is not an array (no throw)", () => {
    expect(() =>
      render(<MemberDetailRecentPayments recentPayments={1500 as unknown as never} />),
    ).not.toThrow();
    expect(screen.getByText("Sem pagamentos.")).toBeTruthy();
  });

  it("lists a well-formed payment", () => {
    render(
      <MemberDetailRecentPayments
        recentPayments={[
          {
            id: "p1",
            amountCents: 1500,
            method: "CASH",
            paidAt: "2026-01-15T10:00:00.000Z",
          },
        ]}
      />,
    );
    expect(screen.getByText(/15,00 €/)).toBeTruthy();
    expect(screen.queryByText("Sem pagamentos.")).toBeNull();
  });
});
