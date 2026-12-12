import { describe, expect, it } from "vitest";
import { ASSISTANT_DOC_EXCERPT_CHARS } from "./assistant-documents.constants";
import {
  DOCS_TOOL_NAME,
  citedSources,
  documentFileUrl,
  documentsToolDefinition,
  hitsForLlm,
  searchQueryFrom,
  type DocumentHit,
} from "./document-search";

const hit = (over: Partial<DocumentHit>): DocumentHit => ({
  documentId: "d1",
  name: "Regulamento Interno",
  pageNumber: 1,
  content: "texto",
  excerpt: null,
  ...over,
});

describe("document search helpers", () => {
  it("describes the tool per audience", () => {
    expect(documentsToolDefinition("public").function.name).toBe(DOCS_TOOL_NAME);
    expect(documentsToolDefinition("public").function.description).toMatch(/públicos/);
    expect(documentsToolDefinition("internal").function.description).toMatch(/internos/);
  });

  it("cleans the search words", () => {
    expect(searchQueryFrom({ pesquisa: "  quotas \n juniores " })).toBe("quotas juniores");
    expect(searchQueryFrom({})).toBe("");
    expect(searchQueryFrom({ pesquisa: "a".repeat(400) })).toHaveLength(300);
  });

  it("sends short pages whole and the highlighted fragments of long ones", () => {
    expect(hitsForLlm([])).toEqual({ resultados: [], nota: "Nada encontrado nos documentos." });
    const long = "x".repeat(ASSISTANT_DOC_EXCERPT_CHARS + 10);
    const out = hitsForLlm([hit({ content: "curto" }), hit({ pageNumber: 2, content: long, excerpt: "fragmento" }), hit({ pageNumber: 3, content: long })]);
    expect(out.resultados).toEqual([
      { documento: "Regulamento Interno", pagina: 1, texto: "curto" },
      { documento: "Regulamento Interno", pagina: 2, texto: "fragmento" },
      { documento: "Regulamento Interno", pagina: 3, texto: long.slice(0, ASSISTANT_DOC_EXCERPT_CHARS) },
    ]);
  });

  it("builds the PDF address at the page for each audience", () => {
    expect(documentFileUrl("public", "a b", 4)).toBe("/api/public/assistant-documents/a%20b/file#page=4");
    expect(documentFileUrl("internal", "x", 1)).toBe("/api/admin/assistant/documents/x/file#page=1");
  });

  it("cites only named documents, at the pages the answer gives (accents and case ignored)", () => {
    const hits = [
      hit({ pageNumber: 3 }),
      hit({ pageNumber: 5 }),
      hit({ pageNumber: 3 }),
      hit({ documentId: "d2", name: "Guia do Atleta", pageNumber: 7 }),
      hit({ documentId: "d3", name: "Atas", pageNumber: 1 }),
    ];
    const sources = citedSources("Até dia 8 (regulamento interno, pág. 5). Ver também o Guia do Atleta.", hits, "public");
    expect(sources).toEqual([
      { documentId: "d1", title: "Regulamento Interno", page: 5, url: "/api/public/assistant-documents/d1/file#page=5" },
      { documentId: "d2", title: "Guia do Atleta", page: 7, url: "/api/public/assistant-documents/d2/file#page=7" },
    ]);
    expect(citedSources("Não encontrei.", hits, "internal")).toEqual([]);
    expect(citedSources("Regulamento Interno, páginas 3", hits, "internal", 1)).toHaveLength(1);
  });
});
