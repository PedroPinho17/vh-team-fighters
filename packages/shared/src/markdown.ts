import { isSafeAbsoluteUrl, isSafeRelativePath } from "./safe-href";

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const HTML_UNESCAPES: Record<string, string> = Object.fromEntries(
  Object.entries(HTML_ESCAPES).map(([char, entity]) => [entity, char]),
);

/** Escape text for HTML element content and quoted attribute values. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);
}

function unescapeHtml(text: string): string {
  return text.replace(/&(?:amp|lt|gt|quot|#39);/g, (entity) => HTML_UNESCAPES[entity]);
}

// Placeholder delimiters for rendered links. NUL is stripped from the input first,
// so authors cannot forge a placeholder.
const PLACEHOLDER = String.fromCharCode(0);
const PLACEHOLDER_RE = new RegExp(`${PLACEHOLDER}(\\d+)${PLACEHOLDER}`, "g");

/**
 * Minimal Markdown → safe HTML for admin-authored content (news, CMS pages).
 * Supports: headings (#, ##, ###), **bold**, *italic*, [links](url), "- " lists,
 * paragraphs and line breaks.
 *
 * Safety: all text is escaped (& < > " '). Links are rendered only for absolute
 * http(s) URLs (new tab, rel="noopener noreferrer") or same-site "/paths" (same tab).
 * Anything else — javascript:, data:, "//host", URLs with quotes or angle brackets —
 * stays as plain, escaped text.
 */
/** Inserts a block break when a heading is immediately followed by a list (no blank line). */
function splitHeadingListBlocks(normalized: string): string {
  const lines = normalized.split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    out.push(line);
    const trimmed = line.trim();
    const next = lines[i + 1];
    if (next != null && /^#{1,3} /.test(trimmed) && /^[-*] /.test(next.trim())) {
      out.push("");
    }
  }
  return out.join("\n");
}

export function markdownToHtml(source: string): string {
  const escaped = escapeHtml(source.split(PLACEHOLDER).join(""));
  const normalized = escaped.replace(/\r\n/g, "\n");
  const blocks = splitHeadingListBlocks(normalized).split(/\n{2,}/);

  return blocks
    .map((block) => {
      const trimmed = block.trim();
      if (!trimmed) return "";

      if (/^### /.test(trimmed)) return `<h3>${inline(trimmed.slice(4))}</h3>`;
      if (/^## /.test(trimmed)) return `<h2>${inline(trimmed.slice(3))}</h2>`;
      if (/^# /.test(trimmed)) return `<h2>${inline(trimmed.slice(2))}</h2>`;

      const lines = trimmed.split("\n");
      if (lines.every((l) => /^[-*] /.test(l))) {
        const items = lines.map((l) => `<li>${inline(l.replace(/^[-*] /, ""))}</li>`).join("");
        return `<ul>${items}</ul>`;
      }

      return `<p>${lines.map(inline).join("<br />")}</p>`;
    })
    .join("");
}

/** Inline formatting on already-escaped text. */
function inline(text: string): string {
  const links: string[] = [];

  // 1. Links → placeholders, so bold/italic can never touch an href.
  let out = text.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (match, label: string, rawUrl: string) => {
    const url = unescapeHtml(rawUrl); // the URL exactly as the author typed it
    let anchor: string;
    if (isSafeAbsoluteUrl(url)) {
      anchor = `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    } else if (isSafeRelativePath(url)) {
      anchor = `<a href="${escapeHtml(url)}">${label}</a>`;
    } else {
      return match; // unsafe or malformed: keep the (escaped) source text
    }
    links.push(anchor);
    return `${PLACEHOLDER}${links.length - 1}${PLACEHOLDER}`;
  });

  // 2. Emphasis.
  out = out
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");

  // 3. Restore links.
  return out.replace(PLACEHOLDER_RE, (_, index: string) => links[Number(index)] ?? "");
}
