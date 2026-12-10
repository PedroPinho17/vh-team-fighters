import { describe, expect, it } from "vitest";
import {
  EMPTY_CUSTOM_PAGE_FORM,
  buildCustomPagePayload,
  createEmptyBlock,
  formFromCustomPage,
} from "./custom-page-editor-modal";

describe("custom page editor helpers", () => {
  it("auto-fills the address from the title while creating", () => {
    const built = buildCustomPagePayload(
      { ...EMPTY_CUSTOM_PAGE_FORM, title: "Equipa Júnior" },
      null,
      { creating: true, slugTouched: false },
    );
    expect(built.ok).toBe(true);
    if (built.ok) {
      expect(built.value.slug).toBe("equipa-junior");
      expect(built.value.title).toBe("Equipa Júnior");
    }
  });

  it("rejects reserved addresses", () => {
    const built = buildCustomPagePayload(
      { ...EMPTY_CUSTOM_PAGE_FORM, title: "Admin", slug: "admin" },
      null,
      { creating: true, slugTouched: true },
    );
    expect(built.ok).toBe(false);
    if (!built.ok) expect(built.errors.slug).toMatch(/reservado|inválido/i);
  });

  it("adds, reorders conceptually and maps detail forms", () => {
    const heading = createEmptyBlock("heading");
    const text = createEmptyBlock("text");
    expect(heading.type).toBe("heading");
    expect(text.type).toBe("text");
    expect(heading.id).not.toBe(text.id);

    const form = formFromCustomPage({
      id: "p1",
      slug: "equipa-junior",
      title: "Equipa Júnior",
      status: "PUBLISHED",
      intro: "Olá",
      seoTitle: null,
      seoDescription: null,
      blocks: [
        { id: "h1", type: "heading", level: 2, text: "Título" },
        { id: "t1", type: "text", content: "Corpo" },
      ],
    });
    expect(form.blocks).toHaveLength(2);
    expect(form.status).toBe("PUBLISHED");

    const saved = buildCustomPagePayload(
      {
        ...form,
        blocks: [
          form.blocks[1]!,
          form.blocks[0]!,
          createEmptyBlock("callout"),
        ].map((block) =>
          block.type === "callout"
            ? { ...block, text: "Destaque", buttonText: "Ir", buttonHref: "/inscricao" }
            : block,
        ),
      },
      null,
      { creating: false, slugTouched: true },
    );
    expect(saved.ok).toBe(true);
    if (saved.ok) {
      expect(saved.value.blocks.map((b) => b.type)).toEqual(["text", "heading", "callout"]);
      expect(saved.value.blocks).toHaveLength(3);
    }
  });

  it("requires image description and safe destinations", () => {
    const built = buildCustomPagePayload(
      {
        ...EMPTY_CUSTOM_PAGE_FORM,
        title: "Galeria",
        slug: "galeria-extra",
        blocks: [
          { id: "i1", type: "image", imageUrl: "pages/foto.jpg", alt: "" },
        ],
      },
      null,
      { creating: false, slugTouched: true },
    );
    expect(built.ok).toBe(false);
  });
});
