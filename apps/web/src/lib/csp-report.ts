/**
 * Parses CSP violation reports, both the legacy `application/csp-report` body
 * ({"csp-report": {...}}) and the Reporting API array ([{type, body: {...}}]),
 * into short log lines without personal data: no query strings, no script samples.
 */

type LegacyReport = {
  "document-uri"?: string;
  "violated-directive"?: string;
  "effective-directive"?: string;
  "blocked-uri"?: string;
  disposition?: string;
};

type ReportingBody = {
  documentURL?: string;
  effectiveDirective?: string;
  blockedURL?: string;
  disposition?: string;
};

/** Origin + path of a URL, or a CSP keyword such as `inline` / `eval`. */
export function safeLocation(raw: unknown): string {
  if (typeof raw !== "string" || !raw) return "-";
  try {
    const url = new URL(raw);
    if (url.protocol === "data:" || url.protocol === "blob:") return url.protocol;
    return `${url.origin}${url.pathname}`.slice(0, 200);
  } catch {
    return raw.replace(/[^\w:'-]/g, "").slice(0, 40) || "-";
  }
}

function line(directive: unknown, blocked: unknown, page: unknown, disposition: unknown): string {
  const d = typeof directive === "string" ? directive.split(" ")[0].slice(0, 40) : "-";
  const mode = disposition === "enforce" ? "enforce" : "report";
  return `${mode} ${d} blocked=${safeLocation(blocked)} page=${pagePath(page)}`;
}

function pagePath(raw: unknown): string {
  if (typeof raw !== "string") return "-";
  try {
    return new URL(raw).pathname.slice(0, 120);
  } catch {
    return "-";
  }
}

export function summarizeCspReports(text: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return [];
  }
  const out: string[] = [];
  if (Array.isArray(parsed)) {
    for (const entry of parsed.slice(0, 20)) {
      const body = (entry as { body?: ReportingBody } | null)?.body;
      if (!body) continue;
      out.push(line(body.effectiveDirective, body.blockedURL, body.documentURL, body.disposition));
    }
    return out;
  }
  const report = (parsed as { "csp-report"?: LegacyReport } | null)?.["csp-report"];
  if (report) {
    out.push(
      line(
        report["effective-directive"] ?? report["violated-directive"],
        report["blocked-uri"],
        report["document-uri"],
        report.disposition,
      ),
    );
  }
  return out;
}

/**
 * Reads a request body as text without ever holding more than `maxBytes`: rejects early on
 * a larger Content-Length and cancels the stream the moment the running total goes over.
 * Returns null when the body is too large.
 */
export async function readBodyCapped(request: Request, maxBytes: number): Promise<string | null> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    all.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(all);
}
