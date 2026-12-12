import type { LlmToolDefinition } from "../llm/llm.types";
import {
  ASSISTANT_DOC_EXCERPT_CHARS,
  ASSISTANT_DOC_QUERY_MAX,
  ASSISTANT_DOC_SEARCH_LIMIT,
} from "./assistant-documents.constants";

export const DOCS_TOOL_NAME = "procurar_documentos";

/** Which documents an assistant may search. */
export type DocumentAudience = "public" | "internal";

export type DocumentHit = {
  documentId: string;
  name: string;
  pageNumber: number;
  content: string;
  excerpt: string | null;
};

/** A cited page, with the address of the PDF opened at that page. */
export type DocumentSource = { documentId: string; title: string; page: number; url: string };

export function documentFileUrl(audience: DocumentAudience, documentId: string, page: number): string {
  const base =
    audience === "public"
      ? `/api/public/assistant-documents/${encodeURIComponent(documentId)}/file`
      : `/api/admin/assistant/documents/${encodeURIComponent(documentId)}/file`;
  return `${base}#page=${page}`;
}

export const DOCS_PROMPT = `Tens também a ferramenta ${DOCS_TOOL_NAME}, que procura nos documentos do clube (regulamentos, guias, atas). Usa-a para perguntas sobre regras, procedimentos ou conteúdo desses documentos.
Quando a resposta vier de um documento, cita-o no fim da frase assim: (Nome do documento, p. N). Se os excertos não responderem à pergunta, diz que não encontraste essa informação nos documentos.`;

export function documentsToolDefinition(audience: DocumentAudience): LlmToolDefinition {
  return {
    type: "function",
    function: {
      name: DOCS_TOOL_NAME,
      description: [
        "Procura nos documentos em PDF do clube e devolve as páginas mais relevantes (nome do documento, número da página e texto).",
        audience === "public"
          ? "Só tem os documentos marcados como públicos."
          : "Tem os documentos públicos e os internos.",
        "Escreve a pesquisa com as palavras importantes da pergunta, em português.",
      ].join(" "),
      parameters: {
        type: "object",
        properties: {
          pesquisa: { type: "string", description: "Palavras a procurar, em português." },
        },
        required: ["pesquisa"],
        additionalProperties: false,
      },
    },
  };
}

export function searchQueryFrom(args: Record<string, unknown>): string {
  const raw = typeof args.pesquisa === "string" ? args.pesquisa : "";
  return raw.replace(/\s+/g, " ").trim().slice(0, ASSISTANT_DOC_QUERY_MAX);
}

/** What the model receives from one search. */
export function hitsForLlm(hits: readonly DocumentHit[]): Record<string, unknown> {
  if (!hits.length) return { resultados: [], nota: "Nada encontrado nos documentos." };
  return {
    resultados: hits.slice(0, ASSISTANT_DOC_SEARCH_LIMIT).map((hit) => ({
      documento: hit.name,
      pagina: hit.pageNumber,
      texto:
        hit.content.length <= ASSISTANT_DOC_EXCERPT_CHARS
          ? hit.content
          : (hit.excerpt || hit.content).slice(0, ASSISTANT_DOC_EXCERPT_CHARS),
    })),
  };
}

function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const PAGE_RE = /\bp(?:ag(?:ina)?)?s?\.?\s*(\d{1,4})/g;

/**
 * Pages to show under the answer: documents the answer names, at the pages it cites (or the
 * best page found for that document when it cites none). At most `max` entries.
 */
export function citedSources(
  answer: string,
  hits: readonly DocumentHit[],
  audience: DocumentAudience,
  max = 5,
): DocumentSource[] {
  const text = fold(answer);
  const cited = new Set([...text.matchAll(PAGE_RE)].map((m) => Number(m[1])));
  const byDoc = new Map<string, { name: string; pages: number[] }>();
  for (const hit of hits) {
    const entry = byDoc.get(hit.documentId) ?? { name: hit.name, pages: [] };
    if (!entry.pages.includes(hit.pageNumber)) entry.pages.push(hit.pageNumber);
    byDoc.set(hit.documentId, entry);
  }
  const out: DocumentSource[] = [];
  for (const [documentId, { name, pages }] of byDoc) {
    const folded = fold(name);
    if (!folded || !text.includes(folded)) continue;
    const chosen = pages.filter((p) => cited.has(p));
    for (const page of chosen.length ? chosen : pages.slice(0, 1)) {
      out.push({ documentId, title: name, page, url: documentFileUrl(audience, documentId, page) });
    }
  }
  return out.slice(0, max);
}
