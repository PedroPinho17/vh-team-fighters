import { FormEvent } from "react";
import type { CustomPageStatus, PageBlock, PageBlockType } from "@vh/shared";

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

export type CustomPagePayload = {
  title: string;
  slug: string;
  status: CustomPageStatus;
  intro: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  blocks: PageBlock[];
};

export type CustomPageEditorModalProps = {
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

/** One kind of page block, e.g. BlockOf<"gallery">. */
export type BlockOf<K extends PageBlockType> = Extract<PageBlock, { type: K }>;
