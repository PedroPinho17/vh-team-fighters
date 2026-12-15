/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { HomeSectionsSkeleton } from "./home-sections-skeleton";
import { t } from "@/lib/i18n";
import { PUBLIC_LOCALES } from "@/lib/locale";

describe("HomeSectionsSkeleton", () => {
  afterEach(cleanup);

  it("is busy, says one short status and hides its grey blocks from screen readers", () => {
    render(<HomeSectionsSkeleton label={t("pt").home.sectionsLoading} />);
    const root = screen.getByTestId("home-sections-skeleton");
    expect(root.getAttribute("aria-busy")).toBe("true");
    expect(screen.getByRole("status").textContent).toBe("A carregar o resto da página…");

    const visual = root.querySelector('[aria-hidden="true"]');
    expect(visual).not.toBeNull();
    // No fake text anywhere: the only text is the status.
    expect(visual!.textContent).toBe("");
    expect(root.textContent).toBe("A carregar o resto da página…");
  });

  it("respects reduced motion and keeps the sections' frame (no layout jump)", () => {
    const { container } = render(<HomeSectionsSkeleton label="x" />);
    for (const block of Array.from(container.querySelectorAll(".animate-pulse"))) {
      expect(block.className).toContain("motion-reduce:animate-none");
    }
    expect(container.innerHTML).toContain("max-w-[1200px] px-6 py-16 md:py-24");
  });

  it("has its status in every public language", () => {
    for (const locale of PUBLIC_LOCALES) {
      expect(t(locale).home.sectionsLoading.trim().length).toBeGreaterThan(0);
    }
  });
});
