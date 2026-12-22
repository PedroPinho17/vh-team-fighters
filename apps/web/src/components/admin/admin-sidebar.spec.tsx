/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CollapsedNav, ExpandedNav, SidebarFooter, type SidebarGroup } from "./admin-sidebar";
import { AdminCommandPalette, filterPaletteItems, paletteItems } from "./admin-command-palette";
import {
  ADMIN_SIDEBAR_COOKIE,
  persistSidebarCollapsed,
  readNavGroupState,
  readStoredSidebarCollapsed,
  resolveOpenGroups,
  writeNavGroupState,
} from "@/lib/admin-sidebar-prefs";
import type { AdminNavGroup } from "@/lib/admin-nav";

const GROUPS: SidebarGroup[] = [
  {
    key: "club",
    label: "Gestão do clube",
    items: [
      { href: "/admin", label: "Painel", icon: "dashboard", exact: true, permission: "clube.painel" },
      { href: "/admin/enrollments", label: "Pedidos de inscrição", icon: "enrollments", permission: "clube.pedidos_inscricao" },
      { href: "/admin/graduacoes", label: "Graduações", icon: "graduations", permission: "clube.graduacoes" },
    ],
  },
  {
    key: "site",
    label: "Site e conteúdos",
    items: [{ href: "/admin/gallery", label: "Galeria", icon: "gallery", permission: "site.gallery" }],
  },
  {
    key: "system",
    label: "Sistema",
    items: [{ href: "/admin/emails", label: "Emails", icon: "emails", permission: "sistema.emails" }],
  },
];

function clearCookie() {
  document.cookie = `${ADMIN_SIDEBAR_COOKIE}=; Path=/admin; Max-Age=0`;
  document.cookie = `${ADMIN_SIDEBAR_COOKIE}=; Max-Age=0`;
}

describe("sidebar preferences", () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearCookie();
  });

  it("keeps the collapsed state in localStorage and in a cookie the server reads", () => {
    expect(readStoredSidebarCollapsed()).toBeNull();
    persistSidebarCollapsed(true);
    expect(window.localStorage.getItem("vh-admin-sidebar")).toBe("collapsed");
    expect(readStoredSidebarCollapsed()).toBe(true);
    persistSidebarCollapsed(false);
    expect(readStoredSidebarCollapsed()).toBe(false);
  });

  it("falls back to the cookie when localStorage has nothing", () => {
    document.cookie = `${ADMIN_SIDEBAR_COOKIE}=collapsed`;
    expect(readStoredSidebarCollapsed()).toBe(true);
  });

  it("opens by default only the group of the current page, and remembers each group", () => {
    expect(resolveOpenGroups(["club", "site", "system"], "site", {})).toEqual({ club: false, site: true, system: false });
    writeNavGroupState({ club: true, system: false });
    expect(readNavGroupState()).toEqual({ club: true, system: false });
    expect(resolveOpenGroups(["club", "site", "system"], null, readNavGroupState())).toEqual({
      club: true,
      site: false,
      system: false,
    });
  });
});

describe("collapsed sidebar", () => {
  afterEach(cleanup);

  it("shows icon-only links with an aria-label and a tooltip on focus", () => {
    render(<CollapsedNav groups={GROUPS} pathname="/admin/graduacoes" pendingEnrollments={0} />);
    const link = screen.getByRole("link", { name: "Graduações" });
    expect(link.textContent).toBe("");
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.focus(link);
    expect(screen.getByRole("tooltip").textContent).toBe("Graduações");
    fireEvent.blur(link);
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.mouseEnter(screen.getByRole("link", { name: "Galeria" }));
    expect(screen.getByRole("tooltip").textContent).toBe("Galeria");
  });

  it("marks the active item and separates the groups", () => {
    const { container } = render(<CollapsedNav groups={GROUPS} pathname="/admin/graduacoes/x" pendingEnrollments={0} />);
    const active = screen.getByRole("link", { name: "Graduações" });
    expect(active.getAttribute("aria-current")).toBe("page");
    expect(active.className).toContain("bg-accent-soft");
    expect(active.className).toContain("before:bg-accent");
    expect(container.querySelectorAll("hr")).toHaveLength(2);
  });

  it("shows pending requests as a red dot, with the count in the label", () => {
    render(<CollapsedNav groups={GROUPS} pathname="/admin" pendingEnrollments={3} />);
    const link = screen.getByRole("link", { name: "Pedidos de inscrição (3 por tratar)" });
    expect(within(link).getByTestId("nav-dot")).toBeTruthy();
  });

  it("has Ver site, Perfil, Instalar aplicação and Sair in the footer", () => {
    const onSignOut = vi.fn();
    const onInstall = vi.fn();
    window.addEventListener("vh:pwa-install", onInstall);
    render(<SidebarFooter collapsed profileHref="/admin/perfil" profileActive={false} onSignOut={onSignOut} />);
    expect(screen.getAllByRole("link").map((l) => l.getAttribute("aria-label"))).toEqual([
      "Ver site (abre noutra janela)",
      "Perfil",
    ]);
    const install = screen.getByRole("button", { name: "Instalar aplicação" });
    expect(install.getAttribute("title")).toBe("Instalar aplicação");
    fireEvent.click(install);
    expect(onInstall).toHaveBeenCalledTimes(1);
    window.removeEventListener("vh:pwa-install", onInstall);
    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(onSignOut).toHaveBeenCalled();
  });

  it("offers the install in the expanded footer and closes the mobile drawer first", () => {
    const onNavigate = vi.fn();
    render(
      <SidebarFooter collapsed={false} profileHref="/admin/perfil" profileActive={false} onSignOut={vi.fn()} onNavigate={onNavigate} />,
    );
    const install = screen.getByRole("button", { name: "Instalar aplicação" });
    expect(install.className).toContain("min-h-11");
    fireEvent.click(install);
    expect(onNavigate).toHaveBeenCalled();
  });

  it("hides the install inside the installed app", () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) =>
      ({ matches: query === "(display-mode: standalone)", addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList) as typeof window.matchMedia;
    try {
      render(<SidebarFooter collapsed={false} profileHref="/admin/perfil" profileActive={false} onSignOut={vi.fn()} />);
      expect(screen.queryByText("Instalar aplicação")).toBeNull();
    } finally {
      window.matchMedia = original;
    }
  });
});

function ExpandedHarness({ initial }: { initial: Record<AdminNavGroup, boolean> }) {
  const [open, setOpen] = useState(initial);
  return (
    <ExpandedNav
      groups={GROUPS}
      pathname="/admin/enrollments"
      pendingEnrollments={3}
      openGroups={open}
      onToggleGroup={(key) => setOpen((prev) => ({ ...prev, [key]: !prev[key] }))}
    />
  );
}

describe("open sidebar", () => {
  afterEach(cleanup);

  it("folds and unfolds each group", () => {
    render(<ExpandedHarness initial={{ club: true, site: false, system: false }} />);
    const club = screen.getByRole("button", { name: "Gestão do clube" });
    expect(club.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("link", { name: /Graduações/ })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Galeria" })).toBeNull();

    fireEvent.click(club);
    expect(club.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("link", { name: /Graduações/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Site e conteúdos" }));
    expect(screen.getByRole("link", { name: "Galeria" })).toBeTruthy();
  });

  it("shows the count of requests still to handle", () => {
    render(<ExpandedHarness initial={{ club: true, site: false, system: false }} />);
    expect(screen.getByTestId("nav-count").textContent).toBe("3");
  });
});

describe("command palette (Ctrl K)", () => {
  afterEach(cleanup);
  const items = paletteItems(GROUPS, "/admin/perfil");

  it("lists every visible page plus the profile, and filters without accents", () => {
    expect(items.map((i) => i.href)).toEqual([
      "/admin",
      "/admin/enrollments",
      "/admin/graduacoes",
      "/admin/gallery",
      "/admin/emails",
      "/admin/perfil",
    ]);
    expect(filterPaletteItems(items, "graduacoes").map((i) => i.href)).toEqual(["/admin/graduacoes"]);
    expect(filterPaletteItems(items, "sistema").map((i) => i.href)).toEqual(["/admin/emails"]);
  });

  it("navigates with the arrows and Enter, and closes", () => {
    const onNavigate = vi.fn();
    const onClose = vi.fn();
    render(<AdminCommandPalette items={items} onClose={onClose} onNavigate={onNavigate} />);
    const input = screen.getByRole("combobox", { name: "Procurar página" });
    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(items.length);
    expect(options[0].getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(screen.getAllByRole("option")[1].getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onClose).toHaveBeenCalled();
    expect(onNavigate).toHaveBeenCalledWith("/admin/enrollments");
  });

  it("opens the only match of a search with Enter", () => {
    const onNavigate = vi.fn();
    render(<AdminCommandPalette items={items} onClose={vi.fn()} onNavigate={onNavigate} />);
    const input = screen.getByRole("combobox", { name: "Procurar página" });
    fireEvent.change(input, { target: { value: "grad" } });
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["GraduaçõesGestão do clube"]);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onNavigate).toHaveBeenCalledWith("/admin/graduacoes");
  });

  it("shows a message when nothing matches", () => {
    render(<AdminCommandPalette items={items} onClose={vi.fn()} onNavigate={vi.fn()} />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "zzz" } });
    expect(screen.getByText("Nenhuma página encontrada.")).toBeTruthy();
  });
});
