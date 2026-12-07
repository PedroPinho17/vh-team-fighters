/**
 * Helpers for the engenharia documentation drift guard.
 * Not exported from the package index — used only by engenharia-doc-sync.spec.ts.
 */

/** True when `name` appears as a whole word (not as a substring of a longer identifier). */
export function mentionsWord(doc: string, name: string): boolean {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?<![A-Za-z0-9_])${escaped}(?![A-Za-z0-9_])`);
  return re.test(doc);
}

/**
 * Entity class names listed under "## 5." / "### " headings in 05-modelo-de-dados.md.
 * Grouped headings ("### Event, Post, GalleryItem, FaqItem") are split on commas;
 * a trailing "(`table`)" suffix is stripped.
 */
export function catalogHeadings(doc: string): string[] {
  const names: string[] = [];
  let inSection = false;
  for (const line of doc.split(/\r?\n/)) {
    if (/^##\s+5\b/.test(line)) {
      inSection = true;
      continue;
    }
    if (inSection && /^##\s+\d/.test(line)) break;
    if (!inSection) continue;
    const heading = line.match(/^###\s+(.+)$/);
    if (!heading) continue;
    const raw = heading[1].replace(/\s*\(`[^`]*`\)\s*$/g, "").trim();
    for (const part of raw.split(",")) {
      const name = part.trim();
      if (name) names.push(name);
    }
  }
  return names;
}

/** Markdown links to relative files: [label](../path) — skips http(s), mailto, anchors-only. */
export function extractRelativeLinks(markdown: string): string[] {
  const links: string[] = [];
  const re = /\[[^\]]*]\(([^)]+)\)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(markdown)) !== null) {
    const raw = match[1].trim().replace(/^<|>$/g, "");
    const href = raw.split(/\s+/)[0] ?? "";
    if (!href || href.startsWith("#")) continue;
    if (/^[a-z][a-z0-9+.-]*:/i.test(href)) continue;
    links.push(href.split("#")[0] ?? href);
  }
  return links;
}
