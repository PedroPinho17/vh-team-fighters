import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SiteHeader } from "./site-header";

let pathname = "/";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
}));

function render(path: string, props: Parameters<typeof SiteHeader>[0] = {}) {
  pathname = path;
  return renderToStaticMarkup(<SiteHeader {...props} />);
}

describe("SiteHeader markup", () => {
  it("is always fixed, never absolute or sticky", () => {
    for (const path of ["/", "/horarios"]) {
      const html = render(path);
      expect(html).toContain("fixed inset-x-0 top-0 z-40");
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

  it("adds an 80px spacer on inner pages only", () => {
    expect(render("/horarios")).toContain('<div aria-hidden="true" class="h-20"></div>');
    expect(render("/")).not.toContain('class="h-20"></div>');
  });

  it("lets the layout override the spacer", () => {
    expect(render("/", { showSpacer: true })).toContain('class="h-20"></div>');
    expect(render("/horarios", { showSpacer: false })).not.toContain('class="h-20"></div>');
  });

  it("starts with the mobile drawer closed", () => {
    const html = render("/horarios");
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("aria-controls");
    expect(html).not.toContain('id="mobile-nav"');
  });

  it("hides links whose content is empty", () => {
    const html = render("/", { hasContent: { coaches: false, fighters: false, history: false } });
    expect(html).not.toContain('href="/coaches"');
    expect(html).not.toContain('href="/lutadores"');
  });

  it("uses the 1200px desktop breakpoint (drawer below)", () => {
    const html = render("/");
    expect(html).toContain("min-[1200px]:flex");
    expect(html).toContain("min-[1200px]:hidden");
  });
});
