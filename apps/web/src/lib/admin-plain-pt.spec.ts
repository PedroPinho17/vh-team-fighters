import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { FIELD_LABELS_PT } from "./content-translations";
import { ADMIN_SECTIONS } from "./admin-nav";
import { HOME_SECTION_LABELS_PT } from "./home-sections";

const SPEC_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = join(SPEC_DIR, "..");

/** Admin surfaces whose user-facing pt-PT copy must stay plain. */
const SCAN_ROOTS = [
  join(ROOT, "app", "admin"),
  join(ROOT, "components", "admin"),
  join(ROOT, "components", "krajee-file-input.tsx"),
  join(ROOT, "components", "markdown-editor.tsx"),
  join(ROOT, "lib", "content-translations.ts"),
  join(ROOT, "lib", "admin-nav.ts"),
  join(ROOT, "lib", "admin-menu.ts"),
  join(ROOT, "lib", "home-sections.ts"),
  join(ROOT, "lib", "password-ux.ts"),
  join(ROOT, "lib", "admin-profile.ts"),
];

/**
 * Forbidden jargon / English / pre-AO90 / pt-BR wording in admin UI copy.
 * Identifier-safe lookbehinds keep modality-slug-err / current-password out.
 */
export const ADMIN_PLAIN_PT_RULES: ReadonlyArray<{ name: string; re: RegExp }> = [
  { name: "hero", re: /\bhero\b/i },
  { name: "cta", re: /\bcta\b/i },
  { name: "label (as field label)", re: /\(label\)/i },
  { name: "link (as field label)", re: /\(link\)/i },
  { name: "link", re: /\blink\b/i },
  { name: "fallback", re: /\bfallback\b/i },
  { name: "legado", re: /\blegado\b/i },
  { name: "full-bleed", re: /full-bleed/i },
  { name: "background-position", re: /background-position/i },
  { name: "badge", re: /\bbadge\b/i },
  { name: "footer", re: /\bfooter\b/i },
  { name: "href", re: /(?<![A-Za-z0-9._$])href(?![A-Za-z0-9._$])/i },
  { name: "slug", re: /(?<![A-Za-z0-9-])slug(?![A-Za-z0-9-])/i },
  { name: "password", re: /(?<![A-Za-z0-9-])passwords?(?![A-Za-z0-9-])/i },
  { name: "passkey", re: /(?<![A-Za-z0-9-])passkeys?(?![A-Za-z0-9-])/i },
  { name: "seo", re: /\bseo\b/i },
  { name: "url", re: /\burl\b/i },
  { name: "markdown", re: /\bmarkdown\b/i },
  { name: "upload", re: /\bupload\b/i },
  { name: "widget", re: /\bwidget\b/i },
  { name: "login", re: /\blogin\b/i },
  { name: "excerpt", re: /\bexcerpt\b/i },
  { name: "bio", re: /\bbio\b/i },
  { name: "coach", re: /\bcoaches?\b/i },
  { name: "actual", re: /\bactual\b/i },
  { name: "desactiv", re: /desactiv/i },
  { name: "activar (AO90: ativar)", re: /\bactivar\b/i },
  { name: "acção", re: /acção/i },
  { name: "busca", re: /\bbusca\b/i },
];

/** Tiny allowlist — only when a forbidden token is genuinely correct pt-PT. */
export const ADMIN_PLAIN_PT_ALLOWLIST = new Set<string>([]);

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

export function looksLikeCodeOrTechToken(raw: string): boolean {
  const s = raw.trim();
  if (!s) return true;
  if (s.includes("${")) return true;
  if (/^\/[\w\-./?#+[\]=&%]+$/.test(s)) return true;
  if (/^#[a-z0-9_-]+$/i.test(s)) return true;
  if (/^https?:\/\//i.test(s) && !/\s/.test(s)) return true;
  if (s.startsWith("@/") || s.startsWith("node:")) return true;
  // Module import specifiers (not user-facing).
  if (/^(next|react|react-dom)(\/[\w.-]+)*$/.test(s)) return true;
  if (/\b(const|return|function|import|export|await|normalizeTextInput|slugify)\b/.test(s)) {
    return true;
  }
  if (
    /^(flex|grid|inline|block|hidden|sr-only|absolute|relative|sticky|size-|h-|w-|min-|max-|p-|m-|px-|py-|pt-|pb-|pl-|pr-|gap-|space-|text-|bg-|border-|rounded-|font-|leading-|tracking-|items-|justify-|overflow-|object-|accent-|animate-|md:|sm:|lg:|xl:)/.test(
      s,
    )
  ) {
    return true;
  }
  if (
    /^[a-z][a-zA-Z0-9_-]*(?:\s+[a-z][a-zA-Z0-9_-]*)*$/.test(s) &&
    !/[àáâãéêíóôõúç ]/i.test(s) &&
    !/\s/.test(s)
  ) {
    return true;
  }
  if (/^[a-z0-9]+(?:-[a-z0-9]+)+(?:\s+[a-z0-9]+(?:-[a-z0-9]+)+)+$/i.test(s)) return true;
  // HTML autocomplete tokens.
  if (/^(current|new|username)-password$/i.test(s)) return true;
  return false;
}

export function extractUiStrings(src: string): string[] {
  const out: string[] = [];
  const re = /(["'`])((?:\\.|(?!\1)[^\\])*)\1/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const raw = m[2]
      .replace(/\\n/g, "\n")
      .replace(/\\"/g, '"')
      .replace(/\\'/g, "'")
      .replace(/\\`/g, "`");
    if (ADMIN_PLAIN_PT_ALLOWLIST.has(raw)) continue;
    if (looksLikeCodeOrTechToken(raw)) continue;
    out.push(raw);
  }

  const jsxText = />([^<>{]+)</g;
  while ((m = jsxText.exec(src))) {
    const t = m[1].replace(/\s+/g, " ").trim();
    if (!t || ADMIN_PLAIN_PT_ALLOWLIST.has(t) || looksLikeCodeOrTechToken(t)) continue;
    out.push(t);
  }
  return out;
}

export function collectPlainPtHits(
  strings: Iterable<string>,
  source: string,
  rules: ReadonlyArray<{ name: string; re: RegExp }> = ADMIN_PLAIN_PT_RULES,
): string[] {
  const hits: string[] = [];
  for (const str of strings) {
    for (const rule of rules) {
      if (rule.re.test(str)) {
        hits.push(`${source}: [${rule.name}] ${JSON.stringify(str)}`);
      }
    }
  }
  return hits;
}

describe("admin plain pt-PT (no technical jargon)", () => {
  it("rule set flags known bad copy and ignores safe tokens", () => {
    const mustFlag = [
      "Título hero",
      "Nova password",
      "Sem upload",
      "CTA principal (label)",
      "Palavra-passe actual",
      "Conta desactivada.",
      "Esta acção é permanente.",
      "motores de busca",
    ];
    const mustPass = [
      "Título",
      "Palavra-passe atual",
      "Conta desativada.",
      "Esta ação é permanente.",
      "modality-slug-err",
      "ctaPrimaryHref",
    ];

    for (const bad of mustFlag) {
      expect(collectPlainPtHits([bad], "self"), `expected to flag ${JSON.stringify(bad)}`).not.toEqual(
        [],
      );
    }
    for (const ok of mustPass) {
      const strings = looksLikeCodeOrTechToken(ok) ? [] : [ok];
      expect(collectPlainPtHits(strings, "self"), `expected not to flag ${JSON.stringify(ok)}`).toEqual(
        [],
      );
    }
  });

  it("dictionaries (FIELD_LABELS_PT, nav, home sections) stay plain", () => {
    const hits = [
      ...collectPlainPtHits(Object.values(FIELD_LABELS_PT), "FIELD_LABELS_PT"),
      ...collectPlainPtHits(
        ADMIN_SECTIONS.map((s) => s.label),
        "ADMIN_SECTIONS",
      ),
      ...collectPlainPtHits(Object.values(HOME_SECTION_LABELS_PT), "HOME_SECTION_LABELS_PT"),
    ];
    expect(hits, hits.join("\n")).toEqual([]);
  });

  it("user-facing admin strings avoid jargon, English and pre-AO90 spellings", () => {
    const hits: string[] = [];
    for (const file of collectScanFiles()) {
      const src = readFileSync(file, "utf8");
      const rel = relative(ROOT, file).replace(/\\/g, "/");
      hits.push(...collectPlainPtHits(extractUiStrings(src), rel));
    }
    expect(hits, hits.join("\n")).toEqual([]);
  });
});
