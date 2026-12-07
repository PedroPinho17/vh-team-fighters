import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { dirname, join, normalize, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { entities } from "./entities";

/** Resolve paths from this spec file's folder (packages/database/src). */
const SPEC_DIR = __dirname;
const REPO_ROOT = resolve(SPEC_DIR, "../../..");
const ENGENHARIA_DIR = join(REPO_ROOT, "docs", "engenharia");
const MODELO_DOC = join(ENGENHARIA_DIR, "05-modelo-de-dados.md");
const MIGRATIONS_DIR = join(SPEC_DIR, "migrations");

function listMigrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith(".ts") && !name.endsWith(".spec.ts"))
    .sort();
}

/** Markdown links to relative files: [label](../path) — skips http(s), mailto, anchors-only. */
function extractRelativeLinks(markdown: string): string[] {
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

describe("engenharia doc sync", () => {
  it("05-modelo-de-dados.md mentions every TypeORM entity class", () => {
    expect(existsSync(MODELO_DOC)).toBe(true);
    const doc = readFileSync(MODELO_DOC, "utf8");
    const missing = entities
      .map((Entity) => Entity.name)
      .filter((name) => !doc.includes(name));
    expect(missing, `Missing entity names in 05-modelo-de-dados.md: ${missing.join(", ")}`).toEqual(
      [],
    );
  });

  it("05-modelo-de-dados.md mentions every migration file", () => {
    const doc = readFileSync(MODELO_DOC, "utf8");
    const migrations = listMigrationFiles();
    expect(migrations.length).toBeGreaterThan(0);
    const missing = migrations.filter((file) => !doc.includes(file));
    expect(
      missing,
      `Missing migration files in history table: ${missing.join(", ")}`,
    ).toEqual([]);
  });

  it("every relative link under docs/engenharia resolves to an existing file", () => {
    const mdFiles = readdirSync(ENGENHARIA_DIR).filter((n) => n.endsWith(".md"));
    const broken: string[] = [];

    for (const file of mdFiles) {
      const abs = join(ENGENHARIA_DIR, file);
      const content = readFileSync(abs, "utf8");
      for (const href of extractRelativeLinks(content)) {
        const target = normalize(resolve(dirname(abs), href));
        if (!existsSync(target) || !statSync(target).isFile()) {
          broken.push(`${file} -> ${href}`);
        }
      }
    }

    expect(broken, `Broken relative links:\n${broken.join("\n")}`).toEqual([]);
  });
});
