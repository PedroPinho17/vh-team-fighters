import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { dirname, join, normalize, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { entities } from "./entities";
import {
  catalogHeadings,
  extractRelativeLinks,
  mentionsWord,
} from "./engenharia-doc-sync";

/** Resolve paths from this spec file's folder (packages/database/src). */
const SPEC_DIR = __dirname;
const REPO_ROOT = resolve(SPEC_DIR, "../../..");
const DOCS_DIR = join(REPO_ROOT, "docs");
const ENGENHARIA_DIR = join(DOCS_DIR, "engenharia");
const MODELO_DOC = join(ENGENHARIA_DIR, "05-modelo-de-dados.md");
const MIGRATIONS_DIR = join(SPEC_DIR, "migrations");

function listMigrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith(".ts") && !name.endsWith(".spec.ts"))
    .sort();
}

function collectMdFiles(dir: string): string[] {
  return readdirSync(dir)
    .filter((n) => n.endsWith(".md"))
    .map((n) => join(dir, n));
}

describe("engenharia-doc-sync helpers (self-tests)", () => {
  it("mentionsWord requires a whole-word match (AssociationPost ≠ Post)", () => {
    const fixture = "See AssociationPost and AssociationPostCategory.";
    expect(mentionsWord(fixture, "AssociationPost")).toBe(true);
    expect(mentionsWord(fixture, "Post")).toBe(false);
  });

  it("catalogHeadings splits grouped ### headings and strips table suffixes", () => {
    const fixture = [
      "## 5. Catálogo",
      "",
      "### User (`user`)",
      "texto",
      "### Event, Post, GalleryItem, FaqItem",
      "mais",
      "## 6. Relacionamentos",
    ].join("\n");
    expect(catalogHeadings(fixture).sort()).toEqual(
      ["Event", "FaqItem", "GalleryItem", "Post", "User"].sort(),
    );
  });

  it("detects a §5 catalog heading that is not an entity (### Ghost)", () => {
    const fixture = ["## 5. Catálogo", "### Ghost", "## 6. Relacionamentos"].join("\n");
    const entityNames = new Set(entities.map((Entity) => Entity.name));
    const extra = catalogHeadings(fixture).filter((name) => !entityNames.has(name));
    expect(extra).toEqual(["Ghost"]);
  });

  it("extractRelativeLinks returns relative paths and skips http(s)/mailto/#anchor", () => {
    const fixture = [
      "[ok](../README.md)",
      "[abs](https://example.com/x)",
      "[mail](mailto:a@b.pt)",
      "[anchor](#sec)",
      "[broken](./missing-file.md)",
    ].join("\n");
    expect(extractRelativeLinks(fixture)).toEqual([
      "../README.md",
      "./missing-file.md",
    ]);
  });
});

describe("engenharia doc sync", () => {
  it("every entity class appears in §5 catalog headings", () => {
    expect(existsSync(MODELO_DOC)).toBe(true);
    const doc = readFileSync(MODELO_DOC, "utf8");
    const headings = new Set(catalogHeadings(doc));
    const missing = entities
      .map((Entity) => Entity.name)
      .filter((name) => !headings.has(name));
    expect(
      missing,
      `Missing entity headings in 05 §5: ${missing.join(", ")}`,
    ).toEqual([]);
  });

  it("every §5 catalog heading is an exported entity class name", () => {
    const doc = readFileSync(MODELO_DOC, "utf8");
    const entityNames = new Set(entities.map((Entity) => Entity.name));
    const extra = catalogHeadings(doc).filter((name) => !entityNames.has(name));
    expect(
      extra,
      `Unknown §5 headings (not an entity class): ${extra.join(", ")}`,
    ).toEqual([]);
  });

  it("05-modelo-de-dados.md mentions every migration file", () => {
    const doc = readFileSync(MODELO_DOC, "utf8");
    const migrations = listMigrationFiles();
    expect(migrations.length).toBeGreaterThan(0);
    const missing = migrations.filter((file) => !mentionsWord(doc, file));
    expect(
      missing,
      `Missing migration files in history table: ${missing.join(", ")}`,
    ).toEqual([]);
  });

  it("every relative link under docs/engenharia and docs/*.md resolves to a file", () => {
    const mdFiles = [
      ...collectMdFiles(ENGENHARIA_DIR),
      ...collectMdFiles(DOCS_DIR),
    ];
    const broken: string[] = [];
    let linkCount = 0;

    for (const abs of mdFiles) {
      const content = readFileSync(abs, "utf8");
      const relFromDocs = abs.slice(REPO_ROOT.length + 1).replace(/\\/g, "/");
      for (const href of extractRelativeLinks(content)) {
        linkCount += 1;
        const target = normalize(resolve(dirname(abs), href));
        if (!existsSync(target) || !statSync(target).isFile()) {
          broken.push(`${relFromDocs} -> ${href}`);
        }
      }
    }

    expect(linkCount).toBeGreaterThan(30);
    expect(broken, `Broken relative links:\n${broken.join("\n")}`).toEqual([]);
  });
});
