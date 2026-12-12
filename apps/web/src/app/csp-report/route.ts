import { summarizeCspReports } from "@/lib/csp-report";

/**
 * CSP violation reports (report-uri in the nonce policy). Logged as one short line each:
 * directive, blocked origin and page path only (never query strings or the full sample),
 * capped per minute so a noisy page cannot flood the logs.
 */
const MAX_BODY_BYTES = 16 * 1024;
const MAX_LINES_PER_MINUTE = 60;
let windowStart = 0;
let linesInWindow = 0;

export async function POST(request: Request): Promise<Response> {
  const text = await request.text().catch(() => "");
  if (text && text.length <= MAX_BODY_BYTES) {
    const now = Date.now();
    if (now - windowStart > 60_000) {
      windowStart = now;
      linesInWindow = 0;
    }
    for (const line of summarizeCspReports(text)) {
      if (linesInWindow >= MAX_LINES_PER_MINUTE) break;
      linesInWindow += 1;
      console.warn(`[csp] ${line}`);
    }
  }
  return new Response(null, { status: 204 });
}
