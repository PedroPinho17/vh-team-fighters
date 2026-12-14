/** @vitest-environment jsdom */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { useState } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { ADMIN_MOBILE_NAV_ID, AdminMobileNav } from "./admin-mobile-nav";

afterEach(() => {
  cleanup();
  document.body.style.overflow = "";
});

/** Same wiring as the panel layout: menu button with aria-expanded / aria-controls. */
function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="Abrir menu"
        aria-expanded={open}
        aria-controls={open ? ADMIN_MOBILE_NAV_ID : undefined}
        onClick={() => setOpen(true)}
      >
        Menu
      </button>
      <main>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- harness stub, not navigation */}
        <a href="/admin/atletas">Conteúdo</a>
      </main>
      {open && (
        <AdminMobileNav onClose={() => setOpen(false)} brand={<span>VH ADMIN</span>}>
          <nav aria-label="Backoffice (móvel)">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- harness stub, not navigation */}
            <a href="/admin">Painel</a>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- harness stub, not navigation */}
            <a href="/admin/atletas">Atletas</a>
          </nav>
        </AdminMobileNav>
      )}
    </>
  );
}

async function openMenu() {
  const user = userEvent.setup();
  render(<Harness />);
  const toggle = screen.getByRole("button", { name: "Abrir menu" });
  await user.click(toggle);
  const dialog = await screen.findByRole("dialog", { name: "Menu do backoffice" });
  return { user, toggle, dialog };
}

describe("AdminMobileNav (backoffice menu under lg)", () => {
  it("opens as a modal drawer, focuses Fechar menu and locks page scroll", async () => {
    const { toggle, dialog } = await openMenu();
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.getAttribute("aria-controls")).toBe(dialog.id);
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    const close = screen.getAllByRole("button", { name: "Fechar menu" }).find((b) => dialog.contains(b))!;
    await waitFor(() => expect(document.activeElement).toBe(close));
    expect(document.body.style.overflow).toBe("hidden");
  });

  it("keeps Tab inside the drawer", async () => {
    const { user, dialog } = await openMenu();
    const links = screen.getAllByRole("link").filter((a) => dialog.contains(a));
    links[links.length - 1].focus();
    await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
    await user.tab({ shift: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("closes on Escape and gives focus back to the menu button", async () => {
    const { user, toggle } = await openMenu();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(toggle);
    expect(document.body.style.overflow).toBe("");
  });

  it("closes with the Fechar menu button", async () => {
    const { user, dialog, toggle } = await openMenu();
    const close = screen.getAllByRole("button", { name: "Fechar menu" }).find((b) => dialog.contains(b))!;
    await user.click(close);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(toggle);
  });

  it("is used by the panel layout, which switches to the sidebar only from lg", () => {
    const layout = readFileSync(join(process.cwd(), "src/app/admin/(panel)/layout.tsx"), "utf8");
    expect(layout).toContain("<AdminMobileNav");
    expect(layout).toMatch(/<aside[\s\S]*?"sticky top-0 hidden[^"]*lg:flex/);
    expect(layout).not.toMatch(/md:hidden|md:flex/);
  });
});
