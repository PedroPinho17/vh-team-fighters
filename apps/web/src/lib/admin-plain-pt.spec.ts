import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { FIELD_LABELS_PT } from "./content-translations";
import { ADMIN_SECTIONS } from "./admin-nav";
import { HOME_SECTION_LABELS_PT } from "./home-sections";

const ROOT = join(process.cwd(), "src");

/** Admin surfaces whose user-facing pt-PT copy must stay plain. */
const SCAN_ROOTS = [
  join(ROOT, "app", "admin"),
  join(ROOT, "components", "admin"),
  join(ROOT, "lib", "content-translations.ts"),
  join(ROOT, "lib", "admin-nav.ts"),
  join(ROOT, "lib", "admin-menu.ts"),
  join(ROOT, "lib", "home-sections.ts"),
];

/**
 * Forbidden jargon / English in admin UI copy.
 * "label" and "link" only as field-label patterns "(label)" / "(link)" / lone "Link".
 * "slug" / "href" ignore kebab-case identifiers (ex. modality-slug-err).
 */
const FORBIDDEN: ReadonlyArray<{ name: string; re: RegExp }> = [
  { name: "Hero", re: /\bHero\b/ },
  { name: "CTA", re: /\bCTA\b/ },
  { name: "label (as field label)", re: /\(label\)/i },
  { name: "link (as field label)", re: /\(link\)/i },
  { name: "Link (lone field label)", re: /(^|[\s>"'])Link([\s<"']|$)/ },
  { name: "fallback", re: /\bfallback\b/i },
  { name: "legado", re: /\blegado\b/i },
  { name: "full-bleed", re: /full-bleed/i },
  { name: "background-position", re: /background-position/i },
  { name: "Badge", re: /\bBadge\b/ },
  { name: "Footer", re: /\bFooter\b/ },
  { name: "href", re: /(?<![A-Za-z0-9._$])href(?![A-Za-z0-9._$])/i },
  { name: "slug", re: /(?<![A-Za-z0-9-])slug(?![A-Za-z0-9-])/i },
];

/**
 * Exact string literals that are genuinely correct pt-PT (or unavoidable)
 * and would otherwise trip a forbidden pattern. Keep this list tiny.
 */
const ALLOWLIST = new Set<string>([
  // None today — add only when a forbidden token is correct Portuguese in context.
]);

function walkFiles(entry: string, out: string[]) {
  const st = statSync(entry);
  if (st.isDirectory()) {
    for (const name of readdirSync(entry)) {
      if (name === "node_modules" || name.startsWith(".")) continue;
      walkFiles(join(entry, name), out);
    }
    return;
  }
  if (!/\.(tsx|ts)$/.test(entry)) return;
  if (/\.spec\.(tsx|ts)$/.test(entry)) return;
  out.push(entry);
}

function collectScanFiles(): string[] {
  const files: string[] = [];
  for (const root of SCAN_ROOTS) {
    walkFiles(root, files);
  }
  return files;
}

function looksLikeCodeOrTechToken(raw: string): boolean {
  const s = raw.trim();
  if (!s) return true;
  if (s.includes("${")) return true;
  if (/^\/[\w\-./?[\]=&%]+$/.test(s)) return true;
  if (/^https?:\/\//i.test(s) && !/\s/.test(s)) return true;
  if (s.startsWith("@/") || s.startsWith("node:")) return true;
  if (/\b(const|return|function|import|export|await|normalizeTextInput|slugify)\b/.test(s)) {
    return true;
  }
  // Tailwind / utility stacks and aria id lists.
  if (
    /^(flex|grid|inline|block|hidden|sr-only|absolute|relative|sticky|size-|h-|w-|min-|max-|p-|m-|px-|py-|pt-|pb-|pl-|pr-|gap-|space-|text-|bg-|border-|rounded-|font-|leading-|tracking-|items-|justify-|overflow-|object-|accent-|animate-|md:|sm:|lg:|xl:)/.test(
      s,
    )
  ) {
    return true;
  }
  if (/^[a-z][a-zA-Z0-9_-]*(?:\s+[a-z][a-zA-Z0-9_-]*)*$/.test(s) && !/[àáâãéêíóôõúç ]/i.test(s) && !/\s/.test(s)) {
    return true;
  }
  // aria-describedby id lists like "modality-slug-err modality-slug-hint"
  if (/^[a-z0-9]+(?:-[a-z0-9]+)+(?:\s+[a-z0-9]+(?:-[a-z0-9]+)+)+$/i.test(s)) return true;
  return false;
}

/** Quoted / template string contents that look like UI copy. */
function extractUiStrings(src: string): string[] {
  const out: string[] = [];
  const re = /(["'`])((?:\\.|(?!\1)[^\\])*)\1/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const raw = m[2]
      .replace(/\\n/g, "\n")
      .replace(/\\"/g, '"')
      .replace(/\\'/g, "'")
      .replace(/\\`/g, "`");
    if (ALLOWLIST.has(raw)) continue;
    if (looksLikeCodeOrTechToken(raw)) continue;
    out.push(raw);
  }

  const jsxText = />([^<>{]+)</g;
  while ((m = jsxText.exec(src))) {
    const t = m[1].replace(/\s+/g, " ").trim();
    if (!t || ALLOWLIST.has(t) || looksLikeCodeOrTechToken(t)) continue;
    out.push(t);
  }
  return out;
}

function collectHits(strings: Iterable<string>, source: string): string[] {
  const hits: string[] = [];
  for (const str of strings) {
    for (const rule of FORBIDDEN) {
      if (rule.re.test(str)) {
        hits.push(`${source}: [${rule.name}] ${JSON.stringify(str)}`);
      }
    }
  }
  return hits;
}

describe("admin plain pt-PT (no technical jargon)", () => {
  it("dictionaries (FIELD_LABELS_PT, nav, home sections) stay plain", () => {
    const hits = [
      ...collectHits(Object.values(FIELD_LABELS_PT), "FIELD_LABELS_PT"),
      ...collectHits(
        ADMIN_SECTIONS.map((s) => s.label),
        "ADMIN_SECTIONS",
      ),
      ...collectHits(Object.values(HOME_SECTION_LABELS_PT), "HOME_SECTION_LABELS_PT"),
    ];
    expect(hits, hits.join("\n")).toEqual([]);
  });

  it("user-facing admin strings avoid Hero/CTA/slug/href/fallback and similar jargon", () => {
    const hits: string[] = [];
    for (const file of collectScanFiles()) {
      const src = readFileSync(file, "utf8");
      const rel = relative(ROOT, file).replace(/\\/g, "/");
      hits.push(...collectHits(extractUiStrings(src), rel));
    }
    expect(hits, hits.join("\n")).toEqual([]);
  });
});
