/** @vitest-environment jsdom */

import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { t } from "@/lib/i18n";
import { headerLabels } from "@/lib/public-ui-labels";
import { SiteHeader } from "./site-header";

vi.mock("next/navigation", () => ({
  usePathname: () => "/horarios",
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn() }),
}));

// The focus trap skips elements without layout boxes; jsdom has none, so pretend all are laid out.
const originalRects = HTMLElement.prototype.getClientRects;
beforeAll(() => {
  HTMLElement.prototype.getClientRects = function getClientRects() {
    return [{}] as unknown as DOMRectList;
  };
});
afterAll(() => {
  HTMLElement.prototype.getClientRects = originalRects;
});
afterEach(() => {
  cleanup();
  document.body.style.overflow = "";
});

async function openMenu() {
  const user = userEvent.setup();
  render(
    <>
      <SiteHeader labels={headerLabels(t("pt"))} phone="912 345 678" email="geral@exemplo.pt" />
      <main id="conteudo">
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- harness stub, not navigation */}
        <a href="/contactos">Conteúdo</a>
      </main>
    </>,
  );
  const toggle = screen.getByRole("button", { name: "Abrir menu" });
  await user.click(toggle);
  const drawer = document.getElementById("mobile-nav")!;
  return { user, toggle, drawer };
}

describe("SiteHeader mobile menu", () => {
  it("opens with aria-expanded, scroll lock, inert page and focus inside", async () => {
    const { toggle, drawer } = await openMenu();
    expect(drawer).toBeTruthy();
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.getAttribute("aria-controls")).toBe("mobile-nav");
    expect(toggle.getAttribute("aria-label")).toBe("Fechar menu");
    expect(document.body.style.overflow).toBe("hidden");
    expect(document.getElementById("conteudo")!.inert).toBe(true);
    await waitFor(() => expect(drawer.contains(document.activeElement)).toBe(true));
    // Below the header, clear of the notch and the home indicator.
    expect(drawer.className).toContain("top-[calc(5rem+env(safe-area-inset-top)+var(--announcement-offset,0px))]");
  });

  it("puts the open drawer above the chat launcher (z-40), outside the header", async () => {
    const { drawer } = await openMenu();
    expect(drawer.className).toContain("z-[60]");
    expect(drawer.className).not.toMatch(/(^|\s)z-(30|40)(\s|$)/);
    // A sibling of <header>, so the header z-40 stacking context does not cap it.
    expect(drawer.closest("header")).toBeNull();
    expect(document.querySelector("header")!.className).toContain("z-40");
  });

  it("traps Tab between the toggle and the drawer", async () => {
    const { user, toggle, drawer } = await openMenu();
    const links = within(drawer).getAllByRole("link");
    links[links.length - 1].focus();
    // Last focusable in the drawer → next Tab wraps back toward the toggle.
    await user.tab();
    expect([toggle, ...Array.from(drawer.querySelectorAll("a, button"))]).toContain(
      document.activeElement,
    );
    toggle.focus();
    await user.tab({ shift: true });
    expect(drawer.contains(document.activeElement)).toBe(true);
  });

  it("closes on Escape, unlocks the page and returns focus to the toggle", async () => {
    const { user, toggle } = await openMenu();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(document.getElementById("mobile-nav")).toBeNull());
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.body.style.overflow).toBe("");
    expect(document.getElementById("conteudo")!.inert).toBe(false);
    expect(document.activeElement).toBe(toggle);
  });

  it("closes when the toggle is pressed again", async () => {
    const { user, toggle } = await openMenu();
    await user.click(toggle);
    await waitFor(() => expect(document.getElementById("mobile-nav")).toBeNull());
    expect(toggle.getAttribute("aria-label")).toBe("Abrir menu");
  });
});
