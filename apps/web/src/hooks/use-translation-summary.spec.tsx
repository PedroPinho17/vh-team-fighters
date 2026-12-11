// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const adminFetch = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin-api", () => ({ adminFetch }));

import { TranslationStatusBadges } from "@/components/admin/translation-status-badges";
import { useTranslationSummary } from "@/hooks/use-translation-summary";
import { generateTranslations, saveManualTranslation } from "@/lib/content-translations";

function ListBadges() {
  const { summary } = useTranslationSummary("post", true);
  return (
    <div data-testid="list">
      <TranslationStatusBadges summary={summary?.items.p1} />
    </div>
  );
}

const entity = (status: "missing" | "complete") => ({
  en: status,
  es: status,
  fr: status,
  missingCount: status === "missing" ? 3 : 0,
  staleCount: 0,
});

describe("admin list translation badges after translating", () => {
  let translated = false;

  beforeEach(() => {
    translated = false;
    adminFetch.mockReset();
    adminFetch.mockImplementation(async (url: string) => {
      if (url.startsWith("/api/admin/translations/summary")) {
        return { entityType: "post", items: { p1: entity(translated ? "complete" : "missing") } };
      }
      translated = true;
      return { generated: 3, skipped: 0, items: [], tags: [] };
    });
  });

  afterEach(cleanup);

  function greenCount() {
    return screen.getByTestId("list").querySelectorAll("[class*='emerald']").length;
  }

  it("«Traduzir tudo» updates the list badges without reloading the page", async () => {
    render(<ListBadges />);
    await waitFor(() => expect(screen.getByTestId("list").textContent).toMatch(/EN/));
    const before = greenCount();
    await generateTranslations({ entityType: "post", entityId: "p1" });
    await waitFor(() => expect(greenCount()).toBeGreaterThan(before));
    expect(greenCount()).toBe(3);
  });

  it("saving a manual translation also updates the list badges", async () => {
    render(<ListBadges />);
    await waitFor(() => expect(screen.getByTestId("list").textContent).toMatch(/EN/));
    const before = greenCount();
    await saveManualTranslation({ entityType: "post", entityId: "p1", field: "title", locale: "en", value: "x" });
    await waitFor(() => expect(greenCount()).toBeGreaterThan(before));
  });

  it("a failed translation request does not reload the badges", async () => {
    render(<ListBadges />);
    await waitFor(() => expect(screen.getByTestId("list").textContent).toMatch(/EN/));
    const calls = adminFetch.mock.calls.length;
    adminFetch.mockRejectedValueOnce(new Error("DeepL"));
    await expect(generateTranslations({ entityType: "post", entityId: "p1" })).rejects.toThrow("DeepL");
    await new Promise((r) => setTimeout(r, 20));
    expect(adminFetch.mock.calls.length).toBe(calls + 1);
  });
});
