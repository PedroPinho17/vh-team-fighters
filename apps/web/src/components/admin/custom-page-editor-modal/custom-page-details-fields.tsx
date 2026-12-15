"use client";

import { slugify } from "@vh/shared";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fieldA11y } from "@/hooks/use-field-errors";
import { CUSTOM_PAGE_ERROR_IDS, SELECT_CLASS } from "./utils";
import type { CustomPageEditorState } from "./use-custom-page-editor";

/** «Dados da página»: title, address, status and intro. */
export function CustomPageDetailsFields({ editor }: { editor: CustomPageEditorState }) {
  const { editingId, form, slugTouched, fieldErrors, onFormChange, onSlugTouched, addressPreview } = editor;
  return (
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
  );
}
