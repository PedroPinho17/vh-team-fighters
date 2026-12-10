import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NovidadesHeader } from "./novidades-header";

describe("NovidadesHeader", () => {
  it("renders tabs with counts and marks the active route", () => {
    const html = renderToStaticMarkup(
      <NovidadesHeader
        locale="pt"
        active="noticias"
        counts={{ noticias: 4, eventos: 2, galeria: 3 }}
      />,
    );
    expect(html).toContain("Novidades");
    expect(html).toContain('href="/noticias"');
    expect(html).toContain('href="/eventos"');
    expect(html).toContain('href="/galeria"');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain(">4<");
    expect(html).toContain(">2<");
    expect(html).toContain(">3<");
  });
});
