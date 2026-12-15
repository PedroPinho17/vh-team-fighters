"use client";

import { ModalActions } from "@/components/admin/admin-modal";
import { EntityTranslationsPanel, UNSAVED_PT_REASON } from "@/components/admin/entity-translations-panel";
import { Button } from "@/components/ui/button";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { CustomPageEditorState } from "./use-custom-page-editor";

/** SEO fields, translations and the form actions. */
export function CustomPageFormActions({ editor }: { editor: CustomPageEditorState }) {
  const {
    editingId,
    form,
    canTranslate,
    deeplConfigured,
    saving,
    translating,
    dirty,
    submitLabel,
    submitDisabled,
    onFormChange,
    onClose,
    onSaveAndTranslate,
    onTranslationDirtyChange,
    translationFields,
  } = editor;
  return (
    <>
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
    </>
  );
}
