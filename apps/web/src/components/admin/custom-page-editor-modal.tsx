"use client";

import { AdminModal } from "@/components/admin/admin-modal";
import { clearAdminFormDraft } from "@/hooks/use-admin-form-draft";
import { cn } from "@/lib/utils";
import { CustomPageBlocksSection } from "./custom-page-editor-modal/custom-page-blocks-section";
import { CustomPageDetailsFields } from "./custom-page-editor-modal/custom-page-details-fields";
import { CustomPageFormActions } from "./custom-page-editor-modal/custom-page-form-actions";
import { CustomPagePreview, EditorModeToggle } from "./custom-page-editor-modal/custom-page-preview";
import type { CustomPageEditorModalProps } from "./custom-page-editor-modal/types";
import { useCustomPageEditor } from "./custom-page-editor-modal/use-custom-page-editor";

export type {
  CustomPageDetail,
  CustomPageForm,
  CustomPagePayload,
} from "./custom-page-editor-modal/types";
export {
  CUSTOM_PAGE_ERROR_IDS,
  EMPTY_CUSTOM_PAGE_FORM,
  blockTypeLabel,
  buildCustomPagePayload,
  createEmptyBlock,
  formFromCustomPage,
  newBlockId,
} from "./custom-page-editor-modal/utils";

/** Editor of a custom page. The state lives in useCustomPageEditor; each part is in ./custom-page-editor-modal. */
export function CustomPageEditorModal(props: CustomPageEditorModalProps) {
  const editor = useCustomPageEditor(props);
  if (!props.open) return null;
  const { editingId, onClose, onSubmit, mode } = editor;

  return (
    <AdminModal
      title={editingId ? "Editar página personalizada" : "Nova página personalizada"}
      onClose={onClose}
      size="xl"
    >
      <EditorModeToggle editor={editor} />
      <CustomPagePreview editor={editor} />
      <form
        id="custom-page-form"
        onSubmit={onSubmit}
        className={cn("grid gap-4", mode === "preview" && "hidden")}
        noValidate
      >
        <CustomPageDetailsFields editor={editor} />
        <CustomPageBlocksSection editor={editor} />
        <CustomPageFormActions editor={editor} />
      </form>
    </AdminModal>
  );
}

export function discardCustomPageDraft(editingId: string | null) {
  clearAdminFormDraft("custom-pages", editingId ?? "new");
}
