/** @vitest-environment jsdom */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EventCard, type PublicEvent } from "./event-card";

vi.mock("@/components/ui/media-image", () => ({
  MediaImage: ({ src, alt, className }: { src: string; alt: string; className?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element -- test stub for next/image
    <img src={src} alt={alt} className={className} data-testid="media-image" />
  ),
}));

vi.mock("@/lib/utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/utils")>();
  return {
    ...actual,
    mediaUrl: (key?: string | null) => (key ? `https://cdn.example/${key}` : null),
  };
});

afterEach(cleanup);

const base: PublicEvent = {
  id: "ev1",
  title: "Jantar de Natal",
  date: "2026-12-24T19:30:00.000Z",
  location: "Associação",
  description: "Uma descrição longa\ncom várias linhas\nque não deve fazer um cartão enorme\nnem esticar a lista.",
};

function renderCard(event: PublicEvent) {
  return render(<EventCard event={event} formatDate={() => "24 dez 2026"} resultTemplate="Resultado: {result}" />);
}

describe("EventCard", () => {
  it("is one link to the detail page with the hover and date block", () => {
    renderCard(base);
    const card = screen.getByTestId("event-card");
    expect(card.tagName).toBe("A");
    expect(card.getAttribute("href")).toBe("/eventos/ev1");
    expect(card.className).toContain("hover:border-accent");
    expect(card.textContent).toContain("24");
    expect(card.textContent).toContain("dez");
    expect(card.querySelectorAll("a")).toHaveLength(0);
  });

  it("cuts the description at 3 lines in the card", () => {
    renderCard(base);
    const description = screen.getByTestId("event-card-description");
    expect(description.className).toContain("line-clamp-3");
    expect(description.textContent).toBe(base.description);
  });

  it("shows the poster as a square thumbnail with an empty alt when there is one", () => {
    renderCard({ ...base, imageKey: "events/poster.webp" });
    const poster = screen.getByTestId("event-card-poster");
    expect(poster.className).toContain("h-24 w-24");
    expect(poster.className).toContain("sm:h-32 sm:w-32");
    expect(poster.className).toContain("rounded-md");
    const img = screen.getByTestId("media-image");
    expect(img.getAttribute("src")).toBe("https://cdn.example/events/poster.webp");
    expect(img.getAttribute("alt")).toBe("");
    expect(img.className).toContain("object-cover");
  });

  it("without a poster the card has no thumbnail", () => {
    renderCard({ ...base, imageKey: null });
    expect(screen.queryByTestId("event-card-poster")).toBeNull();
    expect(screen.queryByTestId("media-image")).toBeNull();
  });

  it("the detail page keeps the full description", () => {
    const detail = readFileSync(join(__dirname, "..", "app/(site)/eventos/[id]/page.tsx"), "utf8");
    expect(detail).toContain("whitespace-pre-wrap");
    expect(detail).not.toContain("line-clamp");
  });
});
