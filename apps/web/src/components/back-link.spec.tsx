/** @vitest-environment jsdom */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BackLink } from "./back-link";
import { SEE_MORE_CLASS } from "./see-more-link";

afterEach(cleanup);

describe("BackLink", () => {
  it("renders the «see more» button look with a left arrow before the label", () => {
    render(<BackLink href="/eventos" label="Eventos" testId="event-back" />);
    const link = screen.getByRole("link", { name: "Eventos" });
    expect(link.getAttribute("href")).toBe("/eventos");
    expect(link.getAttribute("data-testid")).toBe("event-back");
    expect(link.className).toBe(SEE_MORE_CLASS);
    expect(link.className).toContain("min-h-11");
    const icon = link.querySelector("svg");
    expect(icon?.getAttribute("aria-hidden")).toBe("true");
    expect(icon?.getAttribute("class")).toContain("h-4 w-4 shrink-0 text-accent-bright");
    expect(link.firstElementChild).toBe(icon);
    expect(link.textContent).toBe("Eventos");
  });

  it("adds extra classes from the caller", () => {
    render(<BackLink href="/noticias" label="Notícias" className="mb-4" />);
    expect(screen.getByRole("link", { name: "Notícias" }).className).toContain("mb-4");
  });

  it("is the back link of the album, event and news pages", () => {
    const src = (rel: string) => readFileSync(join(__dirname, "..", rel), "utf8");
    expect(src("components/gallery-album-view.tsx")).toContain(
      '<BackLink href="/galeria" label={copy.allAlbums} testId="album-back" />',
    );
    expect(src("app/(site)/eventos/[id]/page.tsx")).toContain('<BackLink href="/eventos" label={copy.back} />');
    expect(src("app/(site)/noticias/[slug]/page.tsx")).toContain('<BackLink href="/noticias" label={copy.back} />');
  });
});
