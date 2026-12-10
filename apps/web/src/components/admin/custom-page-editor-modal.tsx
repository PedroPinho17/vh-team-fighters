"use client";

import { FormEvent, useMemo } from "react";
import {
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
import { MarkdownEditor } from "@/components/markdown-editor";
import { Button } from "@/components/ui/button";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FileUpload } from "@/components/ui/file-upload";
import { clearAdminFormDraft, useAdminFormDraft } from "@/hooks/use-admin-form-draft";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";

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
  }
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

export function buildCustomPagePayload(
  form: CustomPageForm,
  formEl: HTMLFormElement | null,
  options: { creating: boolean; slugTouched: boolean },
): { ok: true; value: CustomPagePayload } | { ok: false; errors: Record<string, string> } {
  if (formEl && !formEl.checkValidity()) {
    requestAnimationFrame(() => focusFirstInvalidField(formEl));
    return { ok: false, errors: {} };
  }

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

  if (!open) return null;

  function updateBlock(id: string, patch: Partial<PageBlock>) {
    onFormChange({
      ...form,
      blocks: form.blocks.map((block) =>
        block.id === id ? ({ ...block, ...patch } as PageBlock) : block,
      ),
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
    const source = form.blocks[index]!;
    const copy = { ...source, id: newBlockId() } as PageBlock;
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

  return (
    <AdminModal
      title={editingId ? "Editar página personalizada" : "Nova página personalizada"}
      onClose={onClose}
      size="xl"
    >
      <form id="custom-page-form" onSubmit={onSubmit} className="grid gap-4" noValidate>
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
            aria-invalid={Boolean(fieldErrors.title) || undefined}
          />
          {fieldErrors.title ? (
            <p className="text-xs text-danger">{fieldErrors.title}</p>
          ) : null}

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
            aria-invalid={Boolean(fieldErrors.slug) || undefined}
          />
          <p className="-mt-2 text-xs text-muted">Pré-visualização: {addressPreview}</p>
          {fieldErrors.slug ? <p className="text-xs text-danger">{fieldErrors.slug}</p> : null}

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
              <Button type="button" size="sm" variant="outline" onClick={() => addBlock("heading")}>
                + Título
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => addBlock("text")}>
                + Texto
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => addBlock("image")}>
                + Imagem
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => addBlock("callout")}>
                + Destaque
              </Button>
            </div>
          </div>

          {fieldErrors.blocks ? <p className="text-xs text-danger">{fieldErrors.blocks}</p> : null}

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
                      {block.type === "heading"
                        ? "Título"
                        : block.type === "text"
                          ? "Texto"
                          : block.type === "image"
                            ? "Imagem"
                            : "Destaque"}{" "}
                      · {index + 1}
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
            fields={[
              { field: "title", ptValue: form.title },
              { field: "intro", ptValue: form.intro },
              { field: "seoTitle", ptValue: form.seoTitle },
              { field: "seoDescription", ptValue: form.seoDescription },
            ]}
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
