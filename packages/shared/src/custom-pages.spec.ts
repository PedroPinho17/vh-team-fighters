import { describe, expect, it } from "vitest";
import {
  RESERVED_CUSTOM_PAGE_SLUGS,
  isSafeImageUrl,
  isValidCustomPageSlug,
  normalizePageBlocks,
  validatePageBlocks,
} from "./custom-pages";

describe("isValidCustomPageSlug", () => {
  it("accepts a normal address", () => {
    expect(isValidCustomPageSlug("equipa-junior")).toBe(true);
  });

  it("rejects reserved first-level routes", () => {
    for (const slug of ["admin", "noticias", "sitemap.xml", "_next"]) {
      expect(isValidCustomPageSlug(slug)).toBe(false);
    }
    expect(RESERVED_CUSTOM_PAGE_SLUGS).toContain("privacidade");
  });

  it("rejects short, long or invalid patterns", () => {
    expect(isValidCustomPageSlug("a")).toBe(false);
    expect(isValidCustomPageSlug("A-B")).toBe(false);
    expect(isValidCustomPageSlug("com espaco")).toBe(false);
    expect(isValidCustomPageSlug(`x${"a".repeat(100)}`)).toBe(false);
  });
});

describe("validatePageBlocks / normalizePageBlocks", () => {
  it("accepts the four foundational block types", () => {
    const blocks = [
      { id: "h1", type: "heading", level: 2, text: "Título" },
      { id: "t1", type: "text", content: "Corpo **negrito**." },
      {
        id: "i1",
        type: "image",
        imageUrl: "/media/pages/foto.jpg",
        alt: "Treino",
        caption: "Sala",
      },
      {
        id: "c1",
        type: "callout",
        title: "Junta-te",
        text: "Vem treinar connosco.",
        buttonText: "Inscrever",
        buttonHref: "/inscricao",
      },
    ];
    expect(validatePageBlocks(blocks)).toEqual([]);
    expect(normalizePageBlocks(blocks)).toHaveLength(4);
  });

  it("rejects unsafe callout href and image urls", () => {
    expect(
      validatePageBlocks([
        {
          id: "c1",
          type: "callout",
          text: "Olá",
          buttonText: "Ir",
          buttonHref: "javascript:alert(1)",
        },
      ]).length,
    ).toBeGreaterThan(0);
    expect(
      validatePageBlocks([
        { id: "i1", type: "image", imageUrl: "http://evil.example/x.png", alt: "x" },
      ]).length,
    ).toBeGreaterThan(0);
    expect(isSafeImageUrl("/media/pages/ok.jpg")).toBe(true);
    expect(isSafeImageUrl("https://cdn.example/ok.jpg")).toBe(true);
    expect(isSafeImageUrl("pages/foto.jpg")).toBe(true);
  });

  it("enforces the 30-block limit", () => {
    const blocks = Array.from({ length: 31 }, (_, i) => ({
      id: `b${i}`,
      type: "heading" as const,
      level: 2 as const,
      text: `T${i}`,
    }));
    expect(validatePageBlocks(blocks)[0]?.message).toMatch(/30/);
  });
});
