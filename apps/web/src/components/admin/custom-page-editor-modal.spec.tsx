// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FormEvent } from "react";
import {
  EMPTY_CUSTOM_PAGE_FORM,
  buildCustomPagePayload,
  createEmptyBlock,
  formFromCustomPage,
  CustomPageEditorModal,
  type CustomPageForm,
} from "./custom-page-editor-modal";

afterEach(cleanup);

vi.mock("@/hooks/use-admin-form-draft", () => ({
  useAdminFormDraft: () => undefined,
  clearAdminFormDraft: vi.fn(),
}));

vi.mock("@/components/admin/entity-translations-panel", () => ({
  EntityTranslationsPanel: () => null,
  UNSAVED_PT_REASON: "Guarda primeiro",
}));

vi.mock("@/components/markdown-editor", () => ({
  MarkdownEditor: ({
    label,
    value,
    onChange,
  }: {
    label: string;
    value: string;
    onChange: (value: string) => void;
  }) => (
    <label>
      {label}
      <textarea aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  ),
}));

vi.mock("@/components/ui/file-upload", () => ({
  FileUpload: ({
    label,
    onChange,
  }: {
    label: string;
    onChange: (key: string | null) => void;
  }) => (
    <button type="button" onClick={() => onChange("pages/teste.jpg")}>
      {label}
    </button>
  ),
}));

vi.mock("@/components/site/page-blocks-renderer", () => ({
  PageBlocksRenderer: ({ blocks }: { blocks: unknown[] }) => (
    <div data-testid="page-blocks-preview">{blocks.length} blocos</div>
  ),
}));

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

  it("names the missing title even when the form element is invalid (no silent native check)", () => {
    const formEl = document.createElement("form");
    const input = document.createElement("input");
    input.required = true;
    formEl.appendChild(input);
    expect(formEl.checkValidity()).toBe(false);
    const built = buildCustomPagePayload({ ...EMPTY_CUSTOM_PAGE_FORM, title: "  " }, formEl, {
      creating: true,
      slugTouched: false,
    });
    expect(built.ok).toBe(false);
    if (!built.ok) expect(built.errors.title).toBe("Indica o título da página.");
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

  it("creates each rich block type and saves a filled page", () => {
    const split = createEmptyBlock("split");
    const gallery = createEmptyBlock("gallery");
    const faq = createEmptyBlock("faq");
    const stats = createEmptyBlock("stats");
    expect([split.type, gallery.type, faq.type, stats.type]).toEqual([
      "split",
      "gallery",
      "faq",
      "stats",
    ]);

    const form = formFromCustomPage({
      id: "p1",
      slug: "equipa-junior",
      title: "Equipa Júnior",
      status: "PUBLISHED",
      intro: "Olá",
      seoTitle: null,
      seoDescription: null,
      blocks: [],
    });

    const saved = buildCustomPagePayload(
      {
        ...form,
        blocks: [
          {
            id: split.id,
            type: "split",
            content: "Texto",
            imageUrl: "pages/a.jpg",
            alt: "Foto",
            imagePosition: "left",
          },
          {
            id: gallery.id,
            type: "gallery",
            columns: 2,
            items: [{ id: "gi1", imageUrl: "pages/b.jpg", alt: "B" }],
          },
          {
            id: faq.id,
            type: "faq",
            items: [{ id: "qi1", question: "Quando?", answer: "Já" }],
          },
          {
            id: stats.id,
            type: "stats",
            items: [{ id: "si1", value: "15+", caption: "Anos" }],
          },
        ],
      },
      null,
      { creating: false, slugTouched: true },
    );
    expect(saved.ok).toBe(true);
    if (saved.ok) {
      expect(saved.value.blocks.map((b) => b.type)).toEqual([
        "split",
        "gallery",
        "faq",
        "stats",
      ]);
    }
  });

  it("requires image description and safe destinations", () => {
    const built = buildCustomPagePayload(
      {
        ...EMPTY_CUSTOM_PAGE_FORM,
        title: "Galeria",
        slug: "galeria-extra",
        blocks: [{ id: "i1", type: "image", imageUrl: "pages/foto.jpg", alt: "" }],
      },
      null,
      { creating: false, slugTouched: true },
    );
    expect(built.ok).toBe(false);
  });
});

describe("CustomPageEditorModal", () => {
  function renderEditor(initial: CustomPageForm = { ...EMPTY_CUSTOM_PAGE_FORM, title: "Página" }) {
    let form = initial;
    const onFormChange = vi.fn((next: CustomPageForm) => {
      form = next;
      rerender(
        <CustomPageEditorModal
          open
          editingId={null}
          form={form}
          slugTouched
          fieldErrors={{}}
          canTranslate={false}
          deeplConfigured={false}
          saving={false}
          translating={false}
          dirty
          submitLabel="Guardar"
          submitDisabled={false}
          onFormChange={onFormChange}
          onSlugTouched={vi.fn()}
          onClose={vi.fn()}
          onSubmit={(e: FormEvent) => e.preventDefault()}
          onSaveAndTranslate={vi.fn()}
          onTranslationDirtyChange={vi.fn()}
          onFieldErrorsChange={vi.fn()}
        />,
      );
    });
    const { rerender } = render(
      <CustomPageEditorModal
        open
        editingId={null}
        form={form}
        slugTouched
        fieldErrors={{}}
        canTranslate={false}
        deeplConfigured={false}
        saving={false}
        translating={false}
        dirty
        submitLabel="Guardar"
        submitDisabled={false}
        onFormChange={onFormChange}
        onSlugTouched={vi.fn()}
        onClose={vi.fn()}
        onSubmit={(e: FormEvent) => e.preventDefault()}
        onSaveAndTranslate={vi.fn()}
        onTranslationDirtyChange={vi.fn()}
        onFieldErrorsChange={vi.fn()}
      />,
    );
    return { onFormChange };
  }

  it("adds each new block type from the toolbar", () => {
    const { onFormChange } = renderEditor();
    fireEvent.click(screen.getByRole("button", { name: "+ Texto e imagem" }));
    fireEvent.click(screen.getByRole("button", { name: "+ Galeria" }));
    fireEvent.click(screen.getByRole("button", { name: "+ Perguntas frequentes" }));
    fireEvent.click(screen.getByRole("button", { name: "+ Números" }));
    const last = onFormChange.mock.calls.at(-1)?.[0] as CustomPageForm;
    expect(last.blocks.map((block) => block.type)).toEqual([
      "split",
      "gallery",
      "faq",
      "stats",
    ]);
  });

  it("toggles pré-visualizar mode from unsaved form state", () => {
    renderEditor({
      ...EMPTY_CUSTOM_PAGE_FORM,
      title: "Equipa",
      intro: "Bem-vindos",
      blocks: [{ id: "h1", type: "heading", level: 2, text: "Olá" }],
    });
    fireEvent.click(screen.getByRole("button", { name: "Pré-visualizar" }));
    expect(screen.getByText("Pré-visualização em português")).toBeTruthy();
    expect(screen.getByTestId("page-blocks-preview").textContent).toContain("1 blocos");
    expect(screen.getByRole("heading", { name: "Equipa" })).toBeTruthy();
  });

  it("keeps the save action available while editing", () => {
    renderEditor({ ...EMPTY_CUSTOM_PAGE_FORM, title: "Guardar teste", slug: "guardar-teste" });
    expect(screen.getByRole("button", { name: "Guardar" })).toBeTruthy();
  });
});
