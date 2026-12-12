/** Document pages an assistant answer cites (built by the API, never by the model). */
export type AssistantSource = { documentId: string; title: string; page: number; url: string };

/** Only addresses of the API's own PDF routes, opened at a page. */
const SOURCE_URL = /^\/api\/(?:public\/assistant-documents|admin\/assistant\/documents)\/[A-Za-z0-9_%-]+\/file#page=\d{1,4}$/;

export function safeSources(value: unknown): AssistantSource[] {
  if (!Array.isArray(value)) return [];
  const out: AssistantSource[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const s = item as Record<string, unknown>;
    if (typeof s.title !== "string" || !s.title.trim()) continue;
    if (typeof s.url !== "string" || !SOURCE_URL.test(s.url)) continue;
    if (typeof s.page !== "number" || !Number.isInteger(s.page) || s.page < 1) continue;
    out.push({ documentId: String(s.documentId ?? ""), title: s.title.trim(), page: s.page, url: s.url });
  }
  return out.slice(0, 5);
}
