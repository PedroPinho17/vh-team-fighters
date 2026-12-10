import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HistoryPageHeader } from "./history-page-header";

describe("HistoryPageHeader", () => {
  it("renders breadcrumb, title, intro and crest media card", () => {
    const html = renderToStaticMarkup(
      <HistoryPageHeader
        locale="pt"
        logoUrl="https://cdn.example/branding/logo.png?v=1"
        title="A nossa história"
        intro="Desde Lobão, com disciplina."
        clubName="VH Team Fighters"
      />,
    );
    expect(html).toContain('data-testid="history-header-logo"');
    expect(html).toContain('src="https://cdn.example/branding/logo.png?v=1"');
    expect(html).toContain("Emblema de VH Team Fighters");
    expect(html).toContain("A nossa história");
    expect(html).toContain("Desde Lobão, com disciplina.");
    expect(html).toContain("O Clube");
    expect(html).toContain("História");
    expect(html).toContain('aria-current="page"');
    expect(html).toContain("rounded-2xl");
    expect(html).toContain("md:grid-cols-");
  });

  it("keeps the title block before the media in DOM order for mobile stacking", () => {
    const html = renderToStaticMarkup(
      <HistoryPageHeader locale="en" logoUrl="/logo.png" title="Our History" />,
    );
    const titleIdx = html.indexOf("Our History");
    const logoIdx = html.indexOf('data-testid="history-header-logo"');
    expect(titleIdx).toBeGreaterThan(-1);
    expect(logoIdx).toBeGreaterThan(titleIdx);
  });
});
