import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HistoryPageHeader } from "./history-page-header";

describe("HistoryPageHeader", () => {
  it("renders the club logo alongside the title and intro", () => {
    const html = renderToStaticMarkup(
      <HistoryPageHeader
        locale="pt"
        logoUrl="https://cdn.example/branding/logo.png?v=1"
        title="A nossa história"
        intro="Desde Lobão, com disciplina."
        clubName="VH Team Fighters"
      />,
    );
    expect(html).toContain("data-testid=\"history-header-logo\"");
    expect(html).toContain('src="https://cdn.example/branding/logo.png?v=1"');
    expect(html).toContain("Emblema de VH Team Fighters");
    expect(html).toContain("A nossa história");
    expect(html).toContain("Desde Lobão, com disciplina.");
    expect(html).toContain("História");
    expect(html).toContain("md:grid-cols-");
    // Frameless crest (no bordered panel), matching Home.
    expect(html).not.toMatch(/history-header-logo[^>]*border border-line/);
    expect(html).not.toMatch(/history-header-logo[^>]*bg-panel/);
  });

  it("keeps the title block before the logo in DOM order for mobile stacking", () => {
    const html = renderToStaticMarkup(
      <HistoryPageHeader locale="en" logoUrl="/logo.png" title="Our History" />,
    );
    const titleIdx = html.indexOf("Our History");
    const logoIdx = html.indexOf("data-testid=\"history-header-logo\"");
    expect(titleIdx).toBeGreaterThan(-1);
    expect(logoIdx).toBeGreaterThan(titleIdx);
  });
});
