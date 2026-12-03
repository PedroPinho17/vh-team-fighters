import "reflect-metadata";
import { describe, expect, it } from "vitest";
import { DataSource } from "typeorm";
import { CmsAssociationSponsors1765000000000, createTypeOrmOptions } from "@vh/database";

const PHASE_1A_TABLES = [
  "SiteSettings",
  "PageContent",
  "Modality",
  "FaqItem",
  "AssociationPost",
  "Sponsor",
];

/**
 * Entity metadata must name every index exactly like the migration, and must not
 * declare unique constraints the migration never created — otherwise
 * `migration:generate` would try to rename/add them (schema drift).
 */
describe("Phase 1A entities vs CmsAssociationSponsors migration", () => {
  it("index names, uniqueness and primary keys match with zero drift", async () => {
    const sql: string[] = [];
    await new CmsAssociationSponsors1765000000000().up({
      query: async (q: string) => {
        sql.push(q);
        return [];
      },
    } as never);
    const migrationIndexes = new Map<string, boolean>(); // name -> unique
    for (const q of sql) {
      const m = q.match(/CREATE (UNIQUE )?INDEX "([^"]+)"/);
      if (m) migrationIndexes.set(m[2], Boolean(m[1]));
    }
    const migrationPks = sql.flatMap((q) => [...q.matchAll(/CONSTRAINT "([^"]+_pkey)"/g)].map((m) => m[1]));

    const ds = new DataSource(createTypeOrmOptions());
    // Builds metadata only; no database connection is opened.
    await (ds as unknown as { buildMetadatas(): Promise<void> }).buildMetadatas();

    const entityIndexes = new Map<string, boolean>();
    const entityPks: string[] = [];
    for (const meta of ds.entityMetadatas.filter((m) => PHASE_1A_TABLES.includes(m.tableName))) {
      for (const index of meta.indices) entityIndexes.set(index.name, index.isUnique);
      expect(meta.uniques.map((u) => u.name), `${meta.tableName} unique constraints`).toEqual([]);
      entityPks.push(ds.namingStrategy.primaryKeyName(meta.tableName, ["id"]));
    }

    expect(Object.fromEntries(entityIndexes)).toEqual(Object.fromEntries(migrationIndexes));
    expect(entityPks.sort()).toEqual(migrationPks.sort());
  });
});
