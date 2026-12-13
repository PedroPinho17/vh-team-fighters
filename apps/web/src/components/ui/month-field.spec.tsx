/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MonthField } from "./month-field";

afterEach(cleanup);

describe("MonthField layout", () => {
  it("puts the shortcuts beside the picker only when the field is wide enough (container query)", () => {
    const { container } = render(<MonthField id="p" value="2026-12" onChange={vi.fn()} />);
    const root = container.firstElementChild!;
    expect(root.className).toContain("@container");
    const group = screen.getByRole("group", { name: "Atalhos de período" });
    const row = group.parentElement!;
    expect(row.className).toContain("@[26rem]:flex-row");
    // Never by viewport: a narrow filter column must not push the shortcuts over its neighbours.
    expect(row.className).not.toContain("sm:flex-row");
  });

  it("stretches the shortcuts across the field when stacked, so one button does not sit alone", () => {
    render(<MonthField id="p" value="2026-12" onChange={vi.fn()} allowYearAndAll={false} />);
    const buttons = screen.getAllByRole("button", { name: "Mês atual" });
    expect(buttons).toHaveLength(1);
    expect(buttons[0].className).toContain("flex-1");
    expect(buttons[0].className).toContain("@[26rem]:flex-none");
  });
});
