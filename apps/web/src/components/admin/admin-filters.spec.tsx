/** @vitest-environment jsdom */

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { AdminFilters } from "./admin-filters";

afterEach(() => {
  cleanup();
});

describe("AdminFilters", () => {
  it("keeps the search visible and folds the other filters behind Filtros on phones", async () => {
    const user = userEvent.setup();
    render(
      <AdminFilters activeCount={2} primary={<input aria-label="Pesquisar" />}>
        <select aria-label="Estado" />
      </AdminFilters>,
    );
    const toggle = screen.getByRole("button", { name: /Filtros/ });
    expect(toggle.textContent).toContain("(2 ativos)");
    expect(toggle.className).toContain("md:hidden");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    const panel = document.getElementById(toggle.getAttribute("aria-controls")!)!;
    expect(panel.className).toContain("max-md:hidden");
    expect(screen.getByLabelText("Pesquisar").closest(".max-md\\:hidden")).toBeNull();

    await user.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(panel.className).not.toContain("max-md:hidden");
  });
});
