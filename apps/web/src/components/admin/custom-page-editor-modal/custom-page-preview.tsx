"use client";

import { ModalActions } from "@/components/admin/admin-modal";
import { PageBlocksRenderer } from "@/components/site/page-blocks-renderer";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CustomPageEditorState } from "./use-custom-page-editor";

/** «Editar» / «Pré-visualizar» switch. */
export function EditorModeToggle({ editor }: { editor: CustomPageEditorState }) {
  const { mode, setMode } = editor;
  return (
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
  );
}

/** Portuguese preview of the page, with its own actions. */
export function CustomPagePreview({ editor }: { editor: CustomPageEditorState }) {
  const { form, submitLabel, submitDisabled, onClose, mode, setMode } = editor;
  return (
    <>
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
    </>
  );
}
