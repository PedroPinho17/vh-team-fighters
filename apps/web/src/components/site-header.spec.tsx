import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { t } from "@/lib/i18n";
import { headerLabels } from "@/lib/public-ui-labels";
import { PUBLIC_MODULE_DEFAULTS } from "@/lib/modules";
import { SiteHeader } from "./site-header";

let pathname = "/";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
}));

function render(path: string, props: Partial<Parameters<typeof SiteHeader>[0]> = {}) {
  pathname = path;
  return renderToStaticMarkup(<SiteHeader labels={headerLabels(t(props.locale ?? "pt"))} {...props} />);
}

describe("SiteHeader markup", () => {
  it("is always fixed, never absolute or sticky", () => {
    for (const path of ["/", "/horarios"]) {
      const html = render(path);
      expect(html).toContain("fixed inset-x-0 top-[var(--announcement-offset,0px)] z-40");
      expect(html).not.toContain("sticky");
      const headerClass = /<header class="([^"]*)"/.exec(html)?.[1] ?? "";
      expect(headerClass).not.toMatch(/\babsolute\b/);
    }
  });

  it("is transparent over the home hero until it scrolls", () => {
    const html = render("/");
    expect(html).toContain("bg-transparent");
    expect(html).not.toContain("backdrop-blur-md");
  });

  it("is solid on inner pages", () => {
    const html = render("/horarios");
    expect(html).toContain("bg-ink/95");
    expect(html).toContain("backdrop-blur-md");
  });

  // 80px plus the top safe-area inset (installed app with a notch / status bar).
  const SPACER = 'class="h-[calc(5rem+env(safe-area-inset-top))]"></div>';

  it("adds an 80px spacer (plus the top safe area) on inner pages only", () => {
    expect(render("/horarios")).toContain(`<div aria-hidden="true" ${SPACER}`);
    expect(render("/")).not.toContain(SPACER);
  });

  it("lets the layout override the spacer", () => {
    expect(render("/", { showSpacer: true })).toContain(SPACER);
    expect(render("/horarios", { showSpacer: false })).not.toContain(SPACER);
  });

  it("keeps the fixed bar clear of the notch", () => {
    const headerClass = /<header class="([^"]*)"/.exec(render("/horarios"))?.[1] ?? "";
    expect(headerClass).toContain("pt-[env(safe-area-inset-top)]");
    expect(headerClass).toContain("pl-[env(safe-area-inset-left)]");
  });

  it("starts with the mobile drawer closed", () => {
    const html = render("/horarios");
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("aria-controls");
    expect(html).not.toContain('id="mobile-nav"');
  });

  it("marks «Associação» with a red dot while an event is coming up", () => {
    const modules = { ...PUBLIC_MODULE_DEFAULTS, association: true };
    const soon = render("/", { modules, associationSoon: true });
    expect(soon).toContain('data-testid="nav-association-dot"');
    expect(soon).toContain("(evento em breve)");
    expect(render("/", { modules })).not.toContain("nav-association-dot");
  });

  it("hides links whose content is empty", () => {
    const html = render("/", { hasContent: { coaches: false, fighters: false, history: false } });
    expect(html).not.toContain('href="/coaches"');
    expect(html).not.toContain('href="/lutadores"');
  });

  describe("admin-managed menu (navItems)", () => {
    const item = (id: string, extra: Record<string, unknown> = {}) => ({
      id,
      key: id,
      label: id.toUpperCase(),
      href: `/${id}`,
      openInNewTab: false,
      children: [],
      ...extra,
    });

    it("renders the API menu instead of the built-in one", () => {
      const html = render("/", { navItems: [item("faq"), item("regras")] });
      expect(html).toContain('href="/faq"');
      expect(html).toContain("REGRAS");
      expect(html).not.toContain('href="/horarios"');
    });

    it("opens external links in a new tab safely", () => {
      const html = render("/", {
        navItems: [item("ext", { href: "https://example.com/x" }), item("flag", { openInNewTab: true })],
      });
      const external = /<a[^>]*href="https:\/\/example\.com\/x"[^>]*>/.exec(html)?.[0] ?? "";
      expect(external).toContain('target="_blank"');
      expect(external).toContain("noopener");
      const flagged = /<a[^>]*href="\/flag"[^>]*>/.exec(html)?.[0] ?? "";
      expect(flagged).toContain('target="_blank"');
    });

    it("renders a parent without link as a dropdown group", () => {
      const html = render("/", {
        navItems: [item("grupo", { href: null, label: "Meu Grupo", children: [item("a"), item("b")] })],
      });
      expect(html).toContain("Meu Grupo");
      expect(html).toContain('id="nav-grupo" aria-expanded="false"');
    });

    it("falls back to the built-in menu when the API menu is unavailable", () => {
      expect(render("/", { navItems: null })).toContain('href="/horarios"');
      expect(render("/")).toContain('href="/horarios"');
    });
  });

  it("uses the 1200px desktop breakpoint (drawer below)", () => {
    const html = render("/");
    expect(html).toContain("min-[1200px]:flex");
    expect(html).toContain("min-[1200px]:hidden");
  });

  it("renders a stacked VH TEAM / FIGHTERS wordmark by default", () => {
    const html = render("/");
    expect(html).toContain("VH TEAM");
    expect(html).toContain("FIGHTERS");
    expect(html).toContain("flex flex-col justify-center leading-none whitespace-nowrap");
    expect(html).toMatch(/aria-label="VH TEAM FIGHTERS:/);
  });

  it("centers a single line when line 2 is empty", () => {
    const html = render("/", { headerBrandLine1: "VH TEAM", headerBrandLine2: "" });
    expect(html).toContain("VH TEAM");
    expect(html).not.toContain(">FIGHTERS<");
    expect(html).toContain("flex items-center leading-none whitespace-nowrap");
    expect(html).toMatch(/aria-label="VH TEAM:/);
  });

  it("uses the 1200px content width with 24px side padding", () => {
    const html = render("/horarios");
    expect(html).toContain("max-w-[1200px]");
    expect(html).toContain("px-6");
  });

  it("keeps Atletas (/lutadores) under O Clube when provided by the admin menu", () => {
    const html = render("/", {
      navItems: [
        {
          id: "clube",
          key: "clube",
          label: "O Clube",
          href: null,
          openInNewTab: false,
          children: [
            {
              id: "historia",
              key: "historia",
              label: "História",
              href: "/historia",
              openInNewTab: false,
              children: [],
            },
            {
              id: "coaches",
              key: "coaches",
              label: "Coaches",
              href: "/coaches",
              openInNewTab: false,
              children: [],
            },
            {
              id: "atletas",
              key: "atletas",
              label: "Atletas",
              href: "/lutadores",
              openInNewTab: false,
              children: [],
            },
          ],
        },
      ],
    });
    expect(html).toContain("O Clube");
    expect(html).toContain('id="nav-clube"');
    // Closed disclosure does not mount children; the group is driven by NavItem, not hardcoded.
    expect(html).not.toContain("Desde 2014");
    expect(html).not.toContain(">Novo<");
  });

  it("styles the enroll CTA with 44px height and 6px radius", () => {
    const html = render("/horarios");
    expect(html).toContain("h-11 min-h-11");
    expect(html).toContain("rounded-md bg-accent");
  });
});
