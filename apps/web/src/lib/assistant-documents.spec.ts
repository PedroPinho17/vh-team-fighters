import { describe, expect, it } from "vitest";
import {
  type AssistantDocument,
  ASSISTANT_DOCUMENTS_ENDPOINT,
  documentFileHref,
  documentFormErrors,
  formatFileSize,
  newDocumentForm,
  replaceFileForm,
  sortDocuments,
} from "./assistant-documents";

const COPY = { nameRequired: "Falta o nome.", fileRequired: "Falta o PDF." };

function doc(id: string, updatedAt: string): AssistantDocument {
  return {
    id,
    name: id,
    visibility: "PUBLIC",
    fileName: `${id}.pdf`,
    sizeBytes: 1000,
    pageCount: 1,
    textPages: 1,
    createdAt: updatedAt,
    updatedAt,
  };
}

describe("assistant documents helpers", () => {
  it("builds the PDF address under the admin endpoint", () => {
    expect(ASSISTANT_DOCUMENTS_ENDPOINT).toBe("/api/admin/assistant/documents");
    expect(documentFileHref("a b")).toBe("/api/admin/assistant/documents/a%20b/file");
  });

  it("builds multipart bodies with a trimmed name", () => {
    const file = new File(["%PDF-1.4"], "a.pdf", { type: "application/pdf" });
    const form = newDocumentForm({ name: "  Guia ", visibility: "INTERNAL", file });
    expect(form.get("name")).toBe("Guia");
    expect(form.get("visibility")).toBe("INTERNAL");
    expect((form.get("file") as File).name).toBe("a.pdf");
    const replace = replaceFileForm(file);
    expect([...replace.keys()]).toEqual(["file"]);
  });

  it("formats sizes in KB and MB", () => {
    expect(formatFileSize(0)).toBe("0 KB");
    expect(formatFileSize(Number.NaN)).toBe("0 KB");
    expect(formatFileSize(100)).toBe("1 KB");
    expect(formatFileSize(830 * 1024)).toBe("830 KB");
    expect(formatFileSize(2.4 * 1024 * 1024)).toBe("2,4 MB");
  });

  it("asks for the name and the file", () => {
    expect(documentFormErrors({ name: " ", file: null }, COPY)).toEqual({ name: "Falta o nome.", file: "Falta o PDF." });
    expect(documentFormErrors({ name: "Guia", file: new File(["x"], "a.pdf") }, COPY)).toEqual({});
  });

  it("sorts by most recent change without touching the input", () => {
    const list = [doc("a", "2026-01-01"), doc("b", "2026-03-01"), doc("c", "2026-02-01")];
    expect(sortDocuments(list).map((d) => d.id)).toEqual(["b", "c", "a"]);
    expect(list.map((d) => d.id)).toEqual(["a", "b", "c"]);
  });
});
