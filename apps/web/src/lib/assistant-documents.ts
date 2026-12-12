import { formatNumber } from "@/lib/format";

/** «Documentos do assistente»: shapes of /api/admin/assistant/documents and form helpers. */

export const ASSISTANT_DOCUMENTS_ENDPOINT = "/api/admin/assistant/documents";

export type DocumentVisibility = "PUBLIC" | "INTERNAL";

export type AssistantDocument = {
  id: string;
  name: string;
  visibility: DocumentVisibility;
  fileName: string;
  sizeBytes: number;
  pageCount: number;
  textPages: number;
  createdAt: string;
  updatedAt: string;
};

/** Address of the PDF (opens with the backoffice session). */
export function documentFileHref(id: string): string {
  return `${ASSISTANT_DOCUMENTS_ENDPOINT}/${encodeURIComponent(id)}/file`;
}

/** Multipart body for a new document (the API checks it is a PDF and reads its text). */
export function newDocumentForm(input: { name: string; visibility: DocumentVisibility; file: File }): FormData {
  const form = new FormData();
  form.append("name", input.name.trim());
  form.append("visibility", input.visibility);
  form.append("file", input.file);
  return form;
}

export function replaceFileForm(file: File): FormData {
  const form = new FormData();
  form.append("file", file);
  return form;
}

/** «2,4 MB» / «830 KB» (pt-PT decimal comma). */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${formatNumber(bytes / (1024 * 1024), { maximumFractionDigits: 1 })} MB`;
}

/** Validation before sending: name required (the file is checked by PdfUpload and the API). */
export function documentFormErrors(
  input: { name: string; file: File | null },
  copy: { nameRequired: string; fileRequired: string },
): { name?: string; file?: string } {
  const errors: { name?: string; file?: string } = {};
  if (!input.name.trim()) errors.name = copy.nameRequired;
  if (!input.file) errors.file = copy.fileRequired;
  return errors;
}

export function sortDocuments(list: readonly AssistantDocument[]): AssistantDocument[] {
  return [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
