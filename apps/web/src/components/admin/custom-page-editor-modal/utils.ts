import {
  isValidCustomPageSlug,
  slugify,
  validatePageBlocks,
  type PageBlock,
  type PageBlockType,
} from "@vh/shared";
import { normalizeTextInput } from "@/lib/form-ux";
import type { CustomPageForm, CustomPageDetail, CustomPagePayload } from "./types";

export const EMPTY_CUSTOM_PAGE_FORM: CustomPageForm = {
  title: "",
  slug: "",
  status: "DRAFT",
  intro: "",
  seoTitle: "",
  seoDescription: "",
  blocks: [],
};

export function formFromCustomPage(page: CustomPageDetail): CustomPageForm {
  return {
    title: page.title,
    slug: page.slug,
    status: page.status,
    intro: page.intro ?? "",
    seoTitle: page.seoTitle ?? "",
    seoDescription: page.seoDescription ?? "",
    blocks: Array.isArray(page.blocks) ? page.blocks : [],
  };
}

export function newBlockId(): string {
  return crypto.randomUUID();
}

export function blockTypeLabel(type: PageBlockType): string {
  switch (type) {
    case "heading":
      return "Título";
    case "text":
      return "Texto";
    case "image":
      return "Imagem";
    case "callout":
      return "Destaque";
    case "split":
      return "Texto e imagem";
    case "gallery":
      return "Galeria";
    case "faq":
      return "Perguntas frequentes";
    case "stats":
      return "Números";
  }
}

export function createEmptyBlock(type: PageBlockType): PageBlock {
  const id = newBlockId();
  switch (type) {
    case "heading":
      return { id, type: "heading", level: 2, text: "" };
    case "text":
      return { id, type: "text", content: "" };
    case "image":
      return { id, type: "image", imageUrl: "", alt: "" };
    case "callout":
      return { id, type: "callout", text: "" };
    case "split":
      return {
        id,
        type: "split",
        imagePosition: "right",
        content: "",
        imageUrl: "",
        alt: "",
      };
    case "gallery":
      return {
        id,
        type: "gallery",
        columns: 2,
        items: [{ id: newBlockId(), imageUrl: "", alt: "" }],
      };
    case "faq":
      return {
        id,
        type: "faq",
        items: [{ id: newBlockId(), question: "", answer: "" }],
      };
    case "stats":
      return {
        id,
        type: "stats",
        items: [{ id: newBlockId(), value: "", caption: "" }],
      };
  }
}

export function cloneBlockForDuplicate(source: PageBlock): PageBlock {
  const id = newBlockId();
  if (source.type === "gallery" || source.type === "faq" || source.type === "stats") {
    return {
      ...source,
      id,
      items: source.items.map((item) => ({ ...item, id: newBlockId() })),
    } as PageBlock;
  }
  return { ...source, id } as PageBlock;
}

/** FieldError ids of the custom page form (aria-describedby on the title and address). */
export const CUSTOM_PAGE_ERROR_IDS = {
  title: "custom-page-title-err",
  slug: "custom-page-address-err",
  blocks: "custom-page-blocks-err",
} as const;

export function buildCustomPagePayload(
  form: CustomPageForm,
  // Kept for callers; every check is below so each error has its own message (no native bubbles).
  _formEl: HTMLFormElement | null,
  options: { creating: boolean; slugTouched: boolean },
): { ok: true; value: CustomPagePayload } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const title = normalizeTextInput(form.title);
  if (!title) errors.title = "Indica o título da página.";

  const slugSource =
    options.creating && !options.slugTouched ? slugify(title) : normalizeTextInput(form.slug);
  if (!isValidCustomPageSlug(slugSource)) {
    errors.slug = "O endereço da página é inválido ou está reservado.";
  }

  const blockIssues = validatePageBlocks(form.blocks);
  if (blockIssues.length > 0) {
    errors.blocks = blockIssues[0]?.message ?? "Os blocos da página são inválidos.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      title,
      slug: slugSource,
      status: form.status,
      intro: normalizeTextInput(form.intro) || null,
      seoTitle: normalizeTextInput(form.seoTitle) || null,
      seoDescription: normalizeTextInput(form.seoDescription) || null,
      blocks: form.blocks,
    },
  };
}

export const SELECT_CLASS =
  "h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

export const ADD_BLOCK_BUTTONS: Array<{ type: PageBlockType; label: string }> = [
  { type: "heading", label: "+ Título" },
  { type: "text", label: "+ Texto" },
  { type: "image", label: "+ Imagem" },
  { type: "callout", label: "+ Destaque" },
  { type: "split", label: "+ Texto e imagem" },
  { type: "gallery", label: "+ Galeria" },
  { type: "faq", label: "+ Perguntas frequentes" },
  { type: "stats", label: "+ Números" },
];

/** Items with one moved up (-1) or down (1); null when it cannot move. */
export function moveItem<T extends { id: string }>(
  items: T[],
  itemId: string,
  direction: -1 | 1,
): T[] | null {
  const index = items.findIndex((item) => item.id === itemId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= items.length) return null;
  const next = [...items];
  const [row] = next.splice(index, 1);
  next.splice(target, 0, row!);
  return next;
}
