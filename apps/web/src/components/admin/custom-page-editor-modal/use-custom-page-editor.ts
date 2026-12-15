"use client";

import { useMemo, useState } from "react";
import { extractCustomPageBlockFields, slugify, type PageBlock, type PageBlockType } from "@vh/shared";
import { useAdminFormDraft } from "@/hooks/use-admin-form-draft";
import { normalizeTextInput } from "@/lib/form-ux";
import type { CustomPageEditorModalProps } from "./types";
import { createEmptyBlock, cloneBlockForDuplicate } from "./utils";

/** State and block operations of the custom page editor. */
export function useCustomPageEditor(props: CustomPageEditorModalProps) {
  const { open, editingId, form, slugTouched, fieldErrors, dirty, onFormChange, onFieldErrorsChange } = props;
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

  return {
    ...props,
    mode,
    setMode,
    addressPreview,
    translationFields,
    updateBlock,
    replaceBlock,
    moveBlock,
    duplicateBlock,
    removeBlock,
    addBlock,
  };
}

export type CustomPageEditorState = ReturnType<typeof useCustomPageEditor>;
