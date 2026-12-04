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
