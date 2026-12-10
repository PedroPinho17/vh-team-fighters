/** @vitest-environment jsdom */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const publicGet = vi.hoisted(() => vi.fn());
const getRequestLocale = vi.hoisted(() => vi.fn(async () => "pt" as const));

vi.mock("@/lib/api", () => ({ publicGet }));
vi.mock("@/lib/locale-server", () => ({ getRequestLocale }));

describe("public /graduacoes page", () => {
  beforeEach(() => {
    publicGet.mockReset();
    getRequestLocale.mockResolvedValue("pt");
  });

  afterEach(() => {
    cleanup();
  });

  it("shows the empty state when no athletes opted in", async () => {
    publicGet.mockResolvedValue([]);
    const { default: Page } = await import("./page");
    const ui = await Page();
    render(ui);
    expect(screen.getByRole("heading", { name: "Graduações" })).toBeTruthy();
    expect(screen.getByText("Ainda não existem graduações públicas registadas.")).toBeTruthy();
  });

  it("renders modality ranks and opted-in athletes", async () => {
    publicGet.mockResolvedValue([
      {
        modalityId: "mod1",
        modalityName: "Kickboxing",
        modalitySlug: "kickboxing",
        ranks: [
          {
            rankId: "r2",
            rankName: "Amarelo",
            colorHex: "#FACC15",
            sortOrder: 1,
            athletes: [{ fullName: "Ana Silva", promotedAt: "2026-01-10" }],
          },
        ],
      },
    ]);
    const { default: Page } = await import("./page");
    const ui = await Page();
    render(ui);
    expect(screen.getByRole("heading", { name: "Kickboxing" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Amarelo" })).toBeTruthy();
    expect(screen.getByText("Ana Silva")).toBeTruthy();
    expect(screen.getByText(/2026-01-10/)).toBeTruthy();
  });
});
