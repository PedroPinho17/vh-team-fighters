import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PUBLIC_MODULE_DEFAULTS } from "@/lib/modules";
import { resolveFooterColumns } from "@/lib/public-nav";
import { SiteFooter, footerGridClass } from "./site-footer";

describe("footerGridClass", () => {
  it("is an explicit track list (brand block + one track per column), never auto-fit", () => {
    expect(footerGridClass(0)).toBe("lg:grid-cols-[1fr]");
    expect(footerGridClass(1)).toBe("lg:grid-cols-[1.2fr_minmax(9rem,1fr)]");
    expect(footerGridClass(2)).toBe("lg:grid-cols-[1.2fr_repeat(2,minmax(9rem,1fr))]");
    expect(footerGridClass(3)).toBe("lg:grid-cols-[1.2fr_repeat(3,minmax(9rem,1fr))]");
    expect(footerGridClass(4)).toBe("lg:grid-cols-[1.2fr_repeat(4,minmax(9rem,1fr))]");
    for (let count = 0; count <= 6; count += 1) {
      expect(footerGridClass(count)).not.toContain("auto-fit");
    }
  });

  it("clamps to the supported range", () => {
    expect(footerGridClass(-3)).toBe(footerGridClass(0));
    expect(footerGridClass(9)).toBe(footerGridClass(4));
  });

  it("matches the number of columns the footer really renders", () => {
    const columns = resolveFooterColumns(PUBLIC_MODULE_DEFAULTS);
    const html = renderToStaticMarkup(<SiteFooter />);
    expect(html).toContain(footerGridClass(columns.length));
  });
});

describe("SiteFooter", () => {
  it("renders brand + tagline without contact or social blocks", () => {
    const html = renderToStaticMarkup(
      <SiteFooter
        settings={{
          id: "1",
          clubName: "VH Team Fighters",
          footerSlogan: "Kickboxing com atitude.",
          navigationLinks: [],
        }}
        contact={{
          address: "Rua Exemplo 1",
          phone: "912 345 678",
          email: "info@example.com",
          instagramUrl: "https://instagram.com/example",
        }}
      />,
    );
    expect(html).toContain("VH Team Fighters");
    expect(html).toContain("Kickboxing com atitude.");
    expect(html).not.toContain("Rua Exemplo 1");
    expect(html).not.toContain("912 345 678");
    expect(html).not.toContain("info@example.com");
    expect(html).not.toContain("Instagram");
    expect(html).toContain("Privacidade");
    expect(html).toContain("href=\"/contactos\"");
  });

  it("labels the treinar contactos link as Aula grátis", () => {
    const html = renderToStaticMarkup(<SiteFooter />);
    expect(html).toContain("Aula grátis");
    expect(html).toContain("O Clube");
    expect(html).toContain("Treinar");
    expect(html).toContain("Novidades");
  });
});
