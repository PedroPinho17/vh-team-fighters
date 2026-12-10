import { describe, expect, it } from "vitest";
import {
  CUSTOM_PAGE_BLOCK_FIELD_MAX,
  RESERVED_CUSTOM_PAGE_SLUGS,
  extractCustomPageBlockFields,
  isCustomPageBlockFieldKey,
  isSafeImageUrl,
  isValidCustomPageSlug,
  normalizePageBlocks,
  shortBlockToken,
  validatePageBlocks,
  type PageBlock,
} from "./custom-pages";
import { isKnownField } from "./translatable-fields";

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

  it("accepts split, gallery, faq and stats blocks", () => {
    const blocks = [
      {
        id: "s1",
        type: "split",
        imagePosition: "left",
        title: "Treino",
        content: "Texto **forte**.",
        imageUrl: "pages/a.jpg",
        alt: "Sala",
        buttonText: "Inscrever",
        buttonHref: "/inscricao",
      },
      {
        id: "g1",
        type: "gallery",
        columns: 3,
        items: [
          { id: "gi1", imageUrl: "pages/1.jpg", alt: "Um", caption: "C1" },
          { id: "gi2", imageUrl: "pages/2.jpg", alt: "Dois" },
        ],
      },
      {
        id: "f1",
        type: "faq",
        title: "Dúvidas",
        items: [{ id: "fi1", question: "Horário?", answer: "Segunda a sexta." }],
      },
      {
        id: "n1",
        type: "stats",
        title: "Números",
        items: [{ id: "ni1", value: "15+", caption: "Anos", note: "No clube" }],
      },
    ];
    expect(validatePageBlocks(blocks)).toEqual([]);
    const normalized = normalizePageBlocks(blocks);
    expect(normalized.map((b) => b.type)).toEqual(["split", "gallery", "faq", "stats"]);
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
    expect(
      validatePageBlocks([
        {
          id: "s1",
          type: "split",
          imagePosition: "right",
          content: "x",
          imageUrl: "pages/ok.jpg",
          alt: "a",
          buttonText: "Ir",
          buttonHref: "javascript:x",
        },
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

describe("extractCustomPageBlockFields", () => {
  it("builds keys <= 60 chars with unique short tokens", () => {
    const longId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    const blocks: PageBlock[] = [
      { id: longId, type: "heading", level: 2, text: "Olá" },
      {
        id: "faq-1",
        type: "faq",
        items: [{ id: "q-1", question: "Quando?", answer: "Amanhã." }],
      },
      {
        id: "stats-1",
        type: "stats",
        items: [{ id: "st-1", value: "15+", caption: "Anos" }],
      },
    ];
    const slots = extractCustomPageBlockFields(blocks);
    expect(slots.every((s) => s.field.length <= CUSTOM_PAGE_BLOCK_FIELD_MAX)).toBe(true);
    expect(slots.every((s) => isCustomPageBlockFieldKey(s.field))).toBe(true);
    expect(slots.map((s) => s.field)).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^b:[a-zA-Z0-9]+:text$/),
        expect.stringMatching(/^b:[a-zA-Z0-9]+:[a-zA-Z0-9]+:question$/),
        expect.stringMatching(/^b:[a-zA-Z0-9]+:[a-zA-Z0-9]+:caption$/),
      ]),
    );
    expect(slots.find((s) => s.pt === "15+")).toBeUndefined();
    expect(shortBlockToken(longId).length).toBeLessThanOrEqual(12);
  });

  it("applies translations back onto blocks", () => {
    const blocks: PageBlock[] = [
      { id: "h1", type: "heading", level: 2, text: "Olá" },
    ];
    const [slot] = extractCustomPageBlockFields(blocks);
    const clone = structuredClone(blocks) as PageBlock[];
    slot!.apply(clone, "Hello");
    expect(clone[0]).toMatchObject({ type: "heading", text: "Hello" });
  });

  it("isKnownField accepts static and block keys for custom_page", () => {
    expect(isKnownField("custom_page", "title")).toBe(true);
    expect(isKnownField("custom_page", "b:abc123:text")).toBe(true);
    expect(isKnownField("custom_page", "b:abc:def:caption")).toBe(true);
    expect(isKnownField("custom_page", "slug")).toBe(false);
    expect(isKnownField("custom_page", "b:")).toBe(false);
  });
});
