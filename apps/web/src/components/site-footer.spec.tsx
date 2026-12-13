import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PUBLIC_MODULE_DEFAULTS } from "@/lib/modules";
import { resolveFooterColumns } from "@/lib/public-nav";
import { SiteFooter, footerGridClass } from "./site-footer";

vi.mock("@/components/language-select", () => ({
  LanguageSelect: () => <div data-testid="footer-language-select">PT</div>,
}));

vi.mock("@/components/back-to-top", () => ({
  BackToTop: ({ label }: { label: string }) => (
    <button type="button" data-testid="footer-back-to-top">
      {label}
    </button>
  ),
}));

describe("footerGridClass", () => {
  it("is an explicit track list, never auto-fit", () => {
    expect(footerGridClass(0)).toBe("lg:grid-cols-[1fr]");
    expect(footerGridClass(3, true)).toContain("lg:grid-cols-");
    for (let count = 0; count <= 6; count += 1) {
      expect(footerGridClass(count)).not.toContain("auto-fit");
      expect(footerGridClass(count, true)).not.toContain("auto-fit");
    }
  });

  it("matches the number of columns the footer really renders", () => {
    const columns = resolveFooterColumns(PUBLIC_MODULE_DEFAULTS);
    const html = renderToStaticMarkup(<SiteFooter />);
    expect(html).toContain(footerGridClass(columns.length, false));
  });
});

describe("SiteFooter", () => {
  it("lets a long email wrap instead of widening the page (1024 px footer column)", () => {
    const html = renderToStaticMarkup(
      <SiteFooter
        settings={{ id: "1", clubName: "VH Team Fighters", navigationLinks: [] }}
        contact={{ email: "secretaria.geral@vhteamfighters-associacao.example" }}
      />,
    );
    const link = html.match(/<a href="mailto:[^"]+" class="([^"]+)"/);
    expect(link).not.toBeNull();
    expect(link![1]).not.toContain("whitespace-nowrap");
    expect(link![1]).toContain("[overflow-wrap:anywhere]");
    expect(link![1]).toContain("min-w-0");
  });

  it("hides social icons when URLs are missing and shows them when present", () => {
    const without = renderToStaticMarkup(
      <SiteFooter
        settings={{
          id: "1",
          clubName: "VH Team Fighters",
          footerSlogan: "Kickboxing com atitude.",
          navigationLinks: [],
        }}
        contact={{ address: "Rua Exemplo 1", phone: "912 345 678", email: "info@example.com" }}
      />,
    );
    expect(without).not.toContain("footer-social-instagram");
    expect(without).not.toContain("footer-social-facebook");
    expect(without).toContain("Rua Exemplo 1");
    expect(without).toContain("912 345 678");
    expect(without).toContain("info@example.com");
    expect(without).toContain("Aula experimental grátis");
    expect(without).toContain("Todos os direitos reservados");

    const withSocial = renderToStaticMarkup(
      <SiteFooter
        contact={{
          instagramUrl: "https://instagram.com/example",
          facebookUrl: "https://facebook.com/example",
        }}
        settings={{
          id: "1",
          clubName: "VH",
          navigationLinks: [],
          associationWhatsapp: "351917673853",
        }}
      />,
    );
    expect(withSocial).toContain("footer-social-instagram");
    expect(withSocial).toContain("footer-social-facebook");
    expect(withSocial).toContain("footer-social-whatsapp");
  });

  it("follows module visibility for nav links and sponsors", () => {
    const html = renderToStaticMarkup(
      <SiteFooter
        modules={{ ...PUBLIC_MODULE_DEFAULTS, association: false, sponsors: false, history: false }}
        hasContent={{ coaches: true, fighters: true, posts: true, events: true, gallery: true }}
      />,
    );
    expect(html).not.toContain("Associação");
    expect(html).not.toContain("História");
    expect(html).toContain("Coaches");
    expect(html).toContain("Lutadores");
    expect(html).toContain("Inscrição");
    expect(html).toContain("Privacidade");
    expect(html).not.toContain('href="/patrocinadores"');
  });

  it("shows at most footerSponsorsMax sponsors (default 8; 0 hides the strip)", () => {
    const sponsors = Array.from({ length: 12 }, (_, i) => ({
      id: `s${i}`,
      name: `Patrocinador ${i}`,
      logoUrl: "",
      tier: "OURO" as const,
      order: i,
    }));
    const modules = { ...PUBLIC_MODULE_DEFAULTS, sponsors: true };
    const count = (html: string) => (html.match(/Patrocinador \d+/g) ?? []).length;
    const base = { id: "1", clubName: "VH", navigationLinks: [] };

    expect(count(renderToStaticMarkup(<SiteFooter modules={modules} sponsors={sponsors} />))).toBe(8);
    expect(
      count(
        renderToStaticMarkup(
          <SiteFooter modules={modules} sponsors={sponsors} settings={{ ...base, footerSponsorsMax: 3 }} />,
        ),
      ),
    ).toBe(3);
    expect(
      count(
        renderToStaticMarkup(
          <SiteFooter modules={modules} sponsors={sponsors} settings={{ ...base, footerSponsorsMax: 0 }} />,
        ),
      ),
    ).toBe(0);
  });

  it("renders back-to-top and language select in the bottom bar", () => {
    const html = renderToStaticMarkup(<SiteFooter />);
    expect(html).toContain("footer-back-to-top");
    expect(html).toContain("footer-language-select");
  });
});
