"use client";

import { FormEvent, useMemo, useState } from "react";
import {
  extractCustomPageBlockFields,
  isValidCustomPageSlug,
  slugify,
  validatePageBlocks,
  type CustomPageStatus,
  type PageBlock,
  type PageBlockType,
} from "@vh/shared";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import {
  EntityTranslationsPanel,
  UNSAVED_PT_REASON,
} from "@/components/admin/entity-translations-panel";
import { PageBlocksRenderer } from "@/components/site/page-blocks-renderer";
import { MarkdownEditor } from "@/components/markdown-editor";
import { Button } from "@/components/ui/button";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FileUpload } from "@/components/ui/file-upload";
import { clearAdminFormDraft, useAdminFormDraft } from "@/hooks/use-admin-form-draft";
import { fieldA11y } from "@/hooks/use-field-errors";
import { normalizeTextInput } from "@/lib/form-ux";
import { cn } from "@/lib/utils";

export type CustomPageForm = {
  title: string;
  slug: string;
  status: CustomPageStatus;
  intro: string;
  seoTitle: string;
  seoDescription: string;
  blocks: PageBlock[];
};

export type CustomPageDetail = {
  id: string;
  slug: string;
  title: string;
  status: CustomPageStatus;
  intro: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  blocks: PageBlock[];
};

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

function cloneBlockForDuplicate(source: PageBlock): PageBlock {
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

export type CustomPagePayload = {
  title: string;
  slug: string;
  status: CustomPageStatus;
  intro: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  blocks: PageBlock[];
};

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

type CustomPageEditorModalProps = {
  open: boolean;
  editingId: string | null;
  form: CustomPageForm;
  slugTouched: boolean;
  fieldErrors: Record<string, string>;
  canTranslate: boolean;
  deeplConfigured: boolean;
  saving: boolean;
  translating: boolean;
  dirty: boolean;
  submitLabel: string;
  submitDisabled: boolean;
  onFormChange: (next: CustomPageForm) => void;
  onSlugTouched: () => void;
  onClose: () => void;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  onSaveAndTranslate: () => void;
  onTranslationDirtyChange: (dirty: boolean) => void;
  onFieldErrorsChange: (errors: Record<string, string>) => void;
};

const SELECT_CLASS =
  "h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

const ADD_BLOCK_BUTTONS: Array<{ type: PageBlockType; label: string }> = [
  { type: "heading", label: "+ Título" },
  { type: "text", label: "+ Texto" },
  { type: "image", label: "+ Imagem" },
  { type: "callout", label: "+ Destaque" },
  { type: "split", label: "+ Texto e imagem" },
  { type: "gallery", label: "+ Galeria" },
  { type: "faq", label: "+ Perguntas frequentes" },
  { type: "stats", label: "+ Números" },
];

export function CustomPageEditorModal({
  open,
  editingId,
  form,
  slugTouched,
  fieldErrors,
  canTranslate,
  deeplConfigured,
  saving,
  translating,
  dirty,
  submitLabel,
  submitDisabled,
  onFormChange,
  onSlugTouched,
  onClose,
  onSubmit,
  onSaveAndTranslate,
  onTranslationDirtyChange,
  onFieldErrorsChange,
}: CustomPageEditorModalProps) {
  const [mode, setMode] = useState<"edit" | "preview">("edit");

  useAdminFormDraft({
    screen: "custom-pages",
    draftId: open ? (editingId ?? "new") : null,
    value: form,
    dirty,
    onRestore: onFormChange,
  });

  const addressPreview = useMemo(() => {
    const raw =
      !editingId && !slugTouched ? slugify(form.title) : normalizeTextInput(form.slug);
    return raw ? `/${raw}` : "/…";
  }, [editingId, form.slug, form.title, slugTouched]);

  const translationFields = useMemo(() => {
    const staticFields = [
      { field: "title", ptValue: form.title },
      { field: "intro", ptValue: form.intro, multiline: true },
      { field: "seoTitle", ptValue: form.seoTitle },
      { field: "seoDescription", ptValue: form.seoDescription, multiline: true },
    ];
    const blockFields = extractCustomPageBlockFields(form.blocks).map((slot) => ({
      field: slot.field,
      label: slot.labelPt,
      ptValue: slot.pt,
      multiline: Boolean(slot.longText),
    }));
    return [...staticFields, ...blockFields];
  }, [form.blocks, form.intro, form.seoDescription, form.seoTitle, form.title]);

  if (!open) return null;

  function updateBlock(id: string, patch: Partial<PageBlock>) {
    onFormChange({
      ...form,
      blocks: form.blocks.map((block) =>
        block.id === id ? ({ ...block, ...patch } as PageBlock) : block,
      ),
    });
  }

  function replaceBlock(id: string, next: PageBlock) {
    onFormChange({
      ...form,
      blocks: form.blocks.map((block) => (block.id === id ? next : block)),
    });
  }

  function moveBlock(id: string, direction: -1 | 1) {
    const index = form.blocks.findIndex((block) => block.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= form.blocks.length) return;
    const next = [...form.blocks];
    const [row] = next.splice(index, 1);
    next.splice(target, 0, row!);
    onFormChange({ ...form, blocks: next });
  }

  function duplicateBlock(id: string) {
    const index = form.blocks.findIndex((block) => block.id === id);
    if (index < 0) return;
    const copy = cloneBlockForDuplicate(form.blocks[index]!);
    const next = [...form.blocks];
    next.splice(index + 1, 0, copy);
    onFormChange({ ...form, blocks: next });
  }

  function removeBlock(id: string) {
    onFormChange({ ...form, blocks: form.blocks.filter((block) => block.id !== id) });
  }

  function addBlock(type: PageBlockType) {
    onFormChange({ ...form, blocks: [...form.blocks, createEmptyBlock(type)] });
    onFieldErrorsChange({ ...fieldErrors, blocks: "" });
  }

  function moveItem<T extends { id: string }>(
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

  return (
    <AdminModal
      title={editingId ? "Editar página personalizada" : "Nova página personalizada"}
      onClose={onClose}
      size="xl"
    >
      <div
        className="mb-4 flex gap-1 border border-line bg-panel/40 p-1"
        role="group"
        aria-label="Modo do editor"
      >
        <button
          type="button"
          className={cn(
            "min-h-11 flex-1 px-3 text-sm uppercase tracking-widest transition",
            mode === "edit"
              ? "bg-accent text-white"
              : "text-muted hover:bg-panel hover:text-cream",
          )}
          aria-pressed={mode === "edit"}
          onClick={() => setMode("edit")}
        >
          Editar
        </button>
        <button
          type="button"
          className={cn(
            "min-h-11 flex-1 px-3 text-sm uppercase tracking-widest transition",
            mode === "preview"
              ? "bg-accent text-white"
              : "text-muted hover:bg-panel hover:text-cream",
          )}
          aria-pressed={mode === "preview"}
          onClick={() => setMode("preview")}
        >
          Pré-visualizar
        </button>
      </div>

      {mode === "preview" ? (
        <div className="space-y-4">
          <p className="text-xs text-muted">Pré-visualização em português</p>
          <div className="border border-line bg-ink/40 px-4 py-8 sm:px-8">
            <h1 className="font-display text-4xl text-cream md:text-5xl">
              {form.title.trim() || "Sem título"}
            </h1>
            {form.intro.trim() ? (
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-cream/75">
                {form.intro}
              </p>
            ) : null}
            <PageBlocksRenderer blocks={form.blocks} />
          </div>
          <ModalActions>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="button" variant="secondary" onClick={() => setMode("edit")}>
              Voltar a editar
            </Button>
            <Button type="submit" form="custom-page-form" disabled={submitDisabled}>
              {submitLabel}
            </Button>
          </ModalActions>
        </div>
      ) : null}

      <form
        id="custom-page-form"
        onSubmit={onSubmit}
        className={cn("grid gap-4", mode === "preview" && "hidden")}
        noValidate
      >
        <section className="space-y-3">
          <h2 className="text-xs uppercase tracking-widest text-muted">Dados da página</h2>
          <FieldLabel htmlFor="custom-page-title" required>
            Título
          </FieldLabel>
          <Input
            id="custom-page-title"
            value={form.title}
            onChange={(e) => {
              const title = e.target.value;
              if (!editingId && !slugTouched) {
                onFormChange({ ...form, title, slug: slugify(title) });
              } else {
                onFormChange({ ...form, title });
              }
            }}
            required
            maxLength={160}
            {...fieldA11y(fieldErrors, "title", CUSTOM_PAGE_ERROR_IDS.title)}
          />
          <FieldError id={CUSTOM_PAGE_ERROR_IDS.title}>{fieldErrors.title}</FieldError>

          <FieldLabel htmlFor="custom-page-address" required>
            Endereço da página
          </FieldLabel>
          <Input
            id="custom-page-address"
            value={form.slug}
            onChange={(e) => {
              onSlugTouched();
              onFormChange({ ...form, slug: e.target.value.toLowerCase() });
            }}
            required
            maxLength={100}
            {...fieldA11y(fieldErrors, "slug", CUSTOM_PAGE_ERROR_IDS.slug, "custom-page-address-preview")}
          />
          <p id="custom-page-address-preview" className="-mt-2 text-xs text-muted">
            Pré-visualização: {addressPreview}
          </p>
          <FieldError id={CUSTOM_PAGE_ERROR_IDS.slug}>{fieldErrors.slug}</FieldError>

          <FieldLabel htmlFor="custom-page-status">Estado</FieldLabel>
          <select
            id="custom-page-status"
            className={SELECT_CLASS}
            value={form.status}
            onChange={(e) =>
              onFormChange({
                ...form,
                status: e.target.value === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
              })
            }
          >
            <option value="DRAFT">Rascunho</option>
            <option value="PUBLISHED">Publicado</option>
          </select>

          <FieldLabel htmlFor="custom-page-intro">Introdução</FieldLabel>
          <Textarea
            id="custom-page-intro"
            value={form.intro}
            onChange={(e) => onFormChange({ ...form, intro: e.target.value })}
            rows={2}
          />
        </section>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs uppercase tracking-widest text-muted">Blocos da página</h2>
            <div className="flex flex-wrap gap-2">
              {ADD_BLOCK_BUTTONS.map((entry) => (
                <Button
                  key={entry.type}
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => addBlock(entry.type)}
                >
                  {entry.label}
                </Button>
              ))}
            </div>
          </div>

          <FieldError id={CUSTOM_PAGE_ERROR_IDS.blocks}>{fieldErrors.blocks}</FieldError>

          {form.blocks.length === 0 ? (
            <p className="border border-dashed border-line-strong px-4 py-8 text-center text-sm text-muted">
              Ainda não há blocos. Usa os botões acima para começar a montar a página.
            </p>
          ) : (
            <ul className="space-y-4">
              {form.blocks.map((block, index) => (
                <li key={block.id} className="border border-line bg-panel/40 p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs uppercase tracking-widest text-muted">
                      {blockTypeLabel(block.type)} · {index + 1}
                    </p>
                    <div className="flex flex-wrap gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={index === 0}
                        onClick={() => moveBlock(block.id, -1)}
                      >
                        Subir
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={index === form.blocks.length - 1}
                        onClick={() => moveBlock(block.id, 1)}
                      >
                        Descer
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => duplicateBlock(block.id)}
                      >
                        Duplicar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => removeBlock(block.id)}
                      >
                        Remover
                      </Button>
                    </div>
                  </div>

                  {block.type === "heading" ? (
                    <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
                      <div>
                        <FieldLabel htmlFor={`heading-level-${block.id}`}>Nível</FieldLabel>
                        <select
                          id={`heading-level-${block.id}`}
                          className={SELECT_CLASS}
                          value={block.level}
                          onChange={(e) =>
                            updateBlock(block.id, {
                              level: e.target.value === "3" ? 3 : 2,
                            })
                          }
                        >
                          <option value="2">2</option>
                          <option value="3">3</option>
                        </select>
                      </div>
                      <div>
                        <FieldLabel htmlFor={`heading-text-${block.id}`} required>
                          Texto do título
                        </FieldLabel>
                        <Input
                          id={`heading-text-${block.id}`}
                          value={block.text}
                          maxLength={160}
                          onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                          required
                        />
                      </div>
                    </div>
                  ) : null}

                  {block.type === "text" ? (
                    <MarkdownEditor
                      label="Texto"
                      value={block.content}
                      onChange={(content) => updateBlock(block.id, { content })}
                    />
                  ) : null}

                  {block.type === "image" ? (
                    <div className="grid gap-3">
                      <FileUpload
                        label="Carregar imagem"
                        folder="pages"
                        value={block.imageUrl || null}
                        onChange={(key) => updateBlock(block.id, { imageUrl: key ?? "" })}
                        preview="wide"
                      />
                      <FieldLabel htmlFor={`image-alt-${block.id}`} required>
                        Descrição da imagem
                      </FieldLabel>
                      <Input
                        id={`image-alt-${block.id}`}
                        value={block.alt}
                        maxLength={200}
                        onChange={(e) => updateBlock(block.id, { alt: e.target.value })}
                        required
                      />
                      <FieldLabel htmlFor={`image-caption-${block.id}`}>Legenda</FieldLabel>
                      <Input
                        id={`image-caption-${block.id}`}
                        value={block.caption ?? ""}
                        maxLength={300}
                        onChange={(e) =>
                          updateBlock(block.id, {
                            caption: e.target.value.trim() ? e.target.value : undefined,
                          })
                        }
                      />
                    </div>
                  ) : null}

                  {block.type === "callout" ? (
                    <div className="grid gap-3">
                      <FieldLabel htmlFor={`callout-title-${block.id}`}>Título do destaque</FieldLabel>
                      <Input
                        id={`callout-title-${block.id}`}
                        value={block.title ?? ""}
                        maxLength={160}
                        onChange={(e) =>
                          updateBlock(block.id, {
                            title: e.target.value.trim() ? e.target.value : undefined,
                          })
                        }
                      />
                      <FieldLabel htmlFor={`callout-text-${block.id}`} required>
                        Texto do destaque
                      </FieldLabel>
                      <Textarea
                        id={`callout-text-${block.id}`}
                        value={block.text}
                        maxLength={1500}
                        rows={3}
                        onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                        required
                      />
                      <FieldLabel htmlFor={`callout-button-text-${block.id}`}>
                        Texto do botão
                      </FieldLabel>
                      <Input
                        id={`callout-button-text-${block.id}`}
                        value={block.buttonText ?? ""}
                        maxLength={80}
                        onChange={(e) =>
                          updateBlock(block.id, {
                            buttonText: e.target.value.trim() ? e.target.value : undefined,
                          })
                        }
                      />
                      <FieldLabel htmlFor={`callout-button-href-${block.id}`}>
                        Para onde leva
                      </FieldLabel>
                      <Input
                        id={`callout-button-href-${block.id}`}
                        value={block.buttonHref ?? ""}
                        maxLength={300}
                        placeholder="/inscricao ou https://…"
                        onChange={(e) =>
                          updateBlock(block.id, {
                            buttonHref: e.target.value.trim() ? e.target.value : undefined,
                          })
                        }
                      />
                    </div>
                  ) : null}

                  {block.type === "split" ? (
                    <div className="grid gap-3">
                      <div
                        className="flex gap-1 border border-line bg-panel/30 p-1"
                        role="group"
                        aria-label="Posição da imagem"
                      >
                        <button
                          type="button"
                          className={cn(
                            "min-h-11 flex-1 px-3 text-sm",
                            block.imagePosition === "left"
                              ? "bg-accent text-white"
                              : "text-muted hover:text-cream",
                          )}
                          aria-pressed={block.imagePosition === "left"}
                          onClick={() => updateBlock(block.id, { imagePosition: "left" })}
                        >
                          Imagem à esquerda
                        </button>
                        <button
                          type="button"
                          className={cn(
                            "min-h-11 flex-1 px-3 text-sm",
                            block.imagePosition === "right"
                              ? "bg-accent text-white"
                              : "text-muted hover:text-cream",
                          )}
                          aria-pressed={block.imagePosition === "right"}
                          onClick={() => updateBlock(block.id, { imagePosition: "right" })}
                        >
                          Imagem à direita
                        </button>
                      </div>
                      <FileUpload
                        label="Carregar imagem"
                        folder="pages"
                        value={block.imageUrl || null}
                        onChange={(key) => updateBlock(block.id, { imageUrl: key ?? "" })}
                        preview="wide"
                      />
                      <FieldLabel htmlFor={`split-alt-${block.id}`} required>
                        Descrição da imagem
                      </FieldLabel>
                      <Input
                        id={`split-alt-${block.id}`}
                        value={block.alt}
                        maxLength={200}
                        onChange={(e) => updateBlock(block.id, { alt: e.target.value })}
                        required
                      />
                      <FieldLabel htmlFor={`split-title-${block.id}`}>Título</FieldLabel>
                      <Input
                        id={`split-title-${block.id}`}
                        value={block.title ?? ""}
                        maxLength={160}
                        onChange={(e) =>
                          updateBlock(block.id, {
                            title: e.target.value.trim() ? e.target.value : undefined,
                          })
                        }
                      />
                      <MarkdownEditor
                        label="Texto"
                        value={block.content}
                        onChange={(content) => updateBlock(block.id, { content })}
                      />
                      <FieldLabel htmlFor={`split-button-text-${block.id}`}>
                        Texto do botão
                      </FieldLabel>
                      <Input
                        id={`split-button-text-${block.id}`}
                        value={block.buttonText ?? ""}
                        maxLength={80}
                        onChange={(e) =>
                          updateBlock(block.id, {
                            buttonText: e.target.value.trim() ? e.target.value : undefined,
                          })
                        }
                      />
                      <FieldLabel htmlFor={`split-button-href-${block.id}`}>
                        Para onde leva
                      </FieldLabel>
                      <Input
                        id={`split-button-href-${block.id}`}
                        value={block.buttonHref ?? ""}
                        maxLength={300}
                        placeholder="/inscricao ou https://…"
                        onChange={(e) =>
                          updateBlock(block.id, {
                            buttonHref: e.target.value.trim() ? e.target.value : undefined,
                          })
                        }
                      />
                    </div>
                  ) : null}

                  {block.type === "gallery" ? (
                    <div className="grid gap-4">
                      <div>
                        <FieldLabel htmlFor={`gallery-cols-${block.id}`}>Colunas</FieldLabel>
                        <select
                          id={`gallery-cols-${block.id}`}
                          className={SELECT_CLASS}
                          value={block.columns}
                          onChange={(e) =>
                            updateBlock(block.id, {
                              columns: e.target.value === "3" ? 3 : 2,
                            })
                          }
                        >
                          <option value="2">2 colunas</option>
                          <option value="3">3 colunas</option>
                        </select>
                      </div>
                      <ul className="space-y-4">
                        {block.items.map((item, itemIndex) => (
                          <li key={item.id} className="border border-line/70 bg-ink/20 p-3">
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs text-muted">Imagem {itemIndex + 1}</p>
                              <div className="flex flex-wrap gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={itemIndex === 0}
                                  onClick={() => {
                                    const items = moveItem(block.items, item.id, -1);
                                    if (items) replaceBlock(block.id, { ...block, items });
                                  }}
                                >
                                  Subir
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={itemIndex === block.items.length - 1}
                                  onClick={() => {
                                    const items = moveItem(block.items, item.id, 1);
                                    if (items) replaceBlock(block.id, { ...block, items });
                                  }}
                                >
                                  Descer
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={block.items.length <= 1}
                                  onClick={() =>
                                    replaceBlock(block.id, {
                                      ...block,
                                      items: block.items.filter((row) => row.id !== item.id),
                                    })
                                  }
                                >
                                  Remover
                                </Button>
                              </div>
                            </div>
                            <div className="grid gap-3">
                              <FileUpload
                                label="Carregar imagem"
                                folder="pages"
                                value={item.imageUrl || null}
                                onChange={(key) =>
                                  replaceBlock(block.id, {
                                    ...block,
                                    items: block.items.map((row) =>
                                      row.id === item.id
                                        ? { ...row, imageUrl: key ?? "" }
                                        : row,
                                    ),
                                  })
                                }
                                preview="wide"
                              />
                              <FieldLabel htmlFor={`gallery-alt-${item.id}`} required>
                                Descrição da imagem
                              </FieldLabel>
                              <Input
                                id={`gallery-alt-${item.id}`}
                                value={item.alt}
                                maxLength={200}
                                onChange={(e) =>
                                  replaceBlock(block.id, {
                                    ...block,
                                    items: block.items.map((row) =>
                                      row.id === item.id ? { ...row, alt: e.target.value } : row,
                                    ),
                                  })
                                }
                                required
                              />
                              <FieldLabel htmlFor={`gallery-caption-${item.id}`}>
                                Legenda
                              </FieldLabel>
                              <Input
                                id={`gallery-caption-${item.id}`}
                                value={item.caption ?? ""}
                                maxLength={300}
                                onChange={(e) =>
                                  replaceBlock(block.id, {
                                    ...block,
                                    items: block.items.map((row) =>
                                      row.id === item.id
                                        ? {
                                            ...row,
                                            caption: e.target.value.trim()
                                              ? e.target.value
                                              : undefined,
                                          }
                                        : row,
                                    ),
                                  })
                                }
                              />
                            </div>
                          </li>
                        ))}
                      </ul>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={block.items.length >= 12}
                        onClick={() =>
                          replaceBlock(block.id, {
                            ...block,
                            items: [
                              ...block.items,
                              { id: newBlockId(), imageUrl: "", alt: "" },
                            ],
                          })
                        }
                      >
                        + Imagem na galeria
                      </Button>
                    </div>
                  ) : null}

                  {block.type === "faq" ? (
                    <div className="grid gap-4">
                      <FieldLabel htmlFor={`faq-title-${block.id}`}>Título da secção</FieldLabel>
                      <Input
                        id={`faq-title-${block.id}`}
                        value={block.title ?? ""}
                        maxLength={160}
                        onChange={(e) =>
                          updateBlock(block.id, {
                            title: e.target.value.trim() ? e.target.value : undefined,
                          })
                        }
                      />
                      <ul className="space-y-4">
                        {block.items.map((item, itemIndex) => (
                          <li key={item.id} className="border border-line/70 bg-ink/20 p-3">
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs text-muted">Pergunta {itemIndex + 1}</p>
                              <div className="flex flex-wrap gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={itemIndex === 0}
                                  onClick={() => {
                                    const items = moveItem(block.items, item.id, -1);
                                    if (items) replaceBlock(block.id, { ...block, items });
                                  }}
                                >
                                  Subir
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={itemIndex === block.items.length - 1}
                                  onClick={() => {
                                    const items = moveItem(block.items, item.id, 1);
                                    if (items) replaceBlock(block.id, { ...block, items });
                                  }}
                                >
                                  Descer
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={block.items.length <= 1}
                                  onClick={() =>
                                    replaceBlock(block.id, {
                                      ...block,
                                      items: block.items.filter((row) => row.id !== item.id),
                                    })
                                  }
                                >
                                  Remover
                                </Button>
                              </div>
                            </div>
                            <div className="grid gap-3">
                              <FieldLabel htmlFor={`faq-q-${item.id}`} required>
                                Pergunta
                              </FieldLabel>
                              <Input
                                id={`faq-q-${item.id}`}
                                value={item.question}
                                maxLength={240}
                                onChange={(e) =>
                                  replaceBlock(block.id, {
                                    ...block,
                                    items: block.items.map((row) =>
                                      row.id === item.id
                                        ? { ...row, question: e.target.value }
                                        : row,
                                    ),
                                  })
                                }
                                required
                              />
                              <FieldLabel htmlFor={`faq-a-${item.id}`} required>
                                Resposta
                              </FieldLabel>
                              <Textarea
                                id={`faq-a-${item.id}`}
                                value={item.answer}
                                maxLength={3000}
                                rows={3}
                                onChange={(e) =>
                                  replaceBlock(block.id, {
                                    ...block,
                                    items: block.items.map((row) =>
                                      row.id === item.id
                                        ? { ...row, answer: e.target.value }
                                        : row,
                                    ),
                                  })
                                }
                                required
                              />
                            </div>
                          </li>
                        ))}
                      </ul>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={block.items.length >= 20}
                        onClick={() =>
                          replaceBlock(block.id, {
                            ...block,
                            items: [
                              ...block.items,
                              { id: newBlockId(), question: "", answer: "" },
                            ],
                          })
                        }
                      >
                        + Pergunta
                      </Button>
                    </div>
                  ) : null}

                  {block.type === "stats" ? (
                    <div className="grid gap-4">
                      <FieldLabel htmlFor={`stats-title-${block.id}`}>Título da secção</FieldLabel>
                      <Input
                        id={`stats-title-${block.id}`}
                        value={block.title ?? ""}
                        maxLength={160}
                        onChange={(e) =>
                          updateBlock(block.id, {
                            title: e.target.value.trim() ? e.target.value : undefined,
                          })
                        }
                      />
                      <ul className="space-y-4">
                        {block.items.map((item, itemIndex) => (
                          <li key={item.id} className="border border-line/70 bg-ink/20 p-3">
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs text-muted">Número {itemIndex + 1}</p>
                              <div className="flex flex-wrap gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={itemIndex === 0}
                                  onClick={() => {
                                    const items = moveItem(block.items, item.id, -1);
                                    if (items) replaceBlock(block.id, { ...block, items });
                                  }}
                                >
                                  Subir
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={itemIndex === block.items.length - 1}
                                  onClick={() => {
                                    const items = moveItem(block.items, item.id, 1);
                                    if (items) replaceBlock(block.id, { ...block, items });
                                  }}
                                >
                                  Descer
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={block.items.length <= 1}
                                  onClick={() =>
                                    replaceBlock(block.id, {
                                      ...block,
                                      items: block.items.filter((row) => row.id !== item.id),
                                    })
                                  }
                                >
                                  Remover
                                </Button>
                              </div>
                            </div>
                            <div className="grid gap-3 sm:grid-cols-3">
                              <div>
                                <FieldLabel htmlFor={`stats-value-${item.id}`} required>
                                  Valor
                                </FieldLabel>
                                <Input
                                  id={`stats-value-${item.id}`}
                                  value={item.value}
                                  maxLength={40}
                                  onChange={(e) =>
                                    replaceBlock(block.id, {
                                      ...block,
                                      items: block.items.map((row) =>
                                        row.id === item.id
                                          ? { ...row, value: e.target.value }
                                          : row,
                                      ),
                                    })
                                  }
                                  required
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <FieldLabel htmlFor={`stats-caption-${item.id}`} required>
                                  Descrição curta
                                </FieldLabel>
                                <Input
                                  id={`stats-caption-${item.id}`}
                                  value={item.caption}
                                  maxLength={100}
                                  onChange={(e) =>
                                    replaceBlock(block.id, {
                                      ...block,
                                      items: block.items.map((row) =>
                                        row.id === item.id
                                          ? { ...row, caption: e.target.value }
                                          : row,
                                      ),
                                    })
                                  }
                                  required
                                />
                              </div>
                            </div>
                            <FieldLabel htmlFor={`stats-note-${item.id}`}>Nota opcional</FieldLabel>
                            <Input
                              id={`stats-note-${item.id}`}
                              value={item.note ?? ""}
                              maxLength={160}
                              onChange={(e) =>
                                replaceBlock(block.id, {
                                  ...block,
                                  items: block.items.map((row) =>
                                    row.id === item.id
                                      ? {
                                          ...row,
                                          note: e.target.value.trim()
                                            ? e.target.value
                                            : undefined,
                                        }
                                      : row,
                                  ),
                                })
                              }
                            />
                          </li>
                        ))}
                      </ul>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={block.items.length >= 6}
                        onClick={() =>
                          replaceBlock(block.id, {
                            ...block,
                            items: [
                              ...block.items,
                              { id: newBlockId(), value: "", caption: "" },
                            ],
                          })
                        }
                      >
                        + Número
                      </Button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <details className="border border-line bg-panel/30 p-4">
          <summary className="cursor-pointer text-xs uppercase tracking-widest text-muted">
            Motores de pesquisa
          </summary>
          <div className="mt-3 grid gap-3">
            <FieldLabel htmlFor="custom-page-seo-title">Título para motores de pesquisa</FieldLabel>
            <Input
              id="custom-page-seo-title"
              value={form.seoTitle}
              maxLength={160}
              onChange={(e) => onFormChange({ ...form, seoTitle: e.target.value })}
            />
            <FieldLabel htmlFor="custom-page-seo-desc">
              Descrição para motores de pesquisa
            </FieldLabel>
            <Textarea
              id="custom-page-seo-desc"
              value={form.seoDescription}
              maxLength={320}
              rows={2}
              onChange={(e) => onFormChange({ ...form, seoDescription: e.target.value })}
            />
          </div>
        </details>

        {editingId ? (
          <EntityTranslationsPanel
            entityType="custom_page"
            entityId={editingId}
            disabled={dirty}
            onDirtyChange={onTranslationDirtyChange}
            disabledReason={UNSAVED_PT_REASON}
            fields={translationFields}
          />
        ) : null}

        <ModalActions>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          {canTranslate && deeplConfigured ? (
            <Button
              type="button"
              variant="secondary"
              disabled={saving || translating || (Boolean(editingId) && !dirty)}
              onClick={onSaveAndTranslate}
            >
              Guardar e traduzir
            </Button>
          ) : null}
          <Button type="submit" form="custom-page-form" disabled={submitDisabled}>
            {submitLabel}
          </Button>
        </ModalActions>
      </form>
    </AdminModal>
  );
}

export function discardCustomPageDraft(editingId: string | null) {
  clearAdminFormDraft("custom-pages", editingId ?? "new");
}
