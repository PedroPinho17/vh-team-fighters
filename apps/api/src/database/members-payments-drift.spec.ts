import "reflect-metadata";
import { describe, expect, it } from "vitest";
import { DataSource } from "typeorm";
import { createTypeOrmOptions, MembersPaymentsCharges1765100000000 } from "@vh/database";

const PHASE_2A_TABLES = [
  "Plan",
  "Member",
  "Charge",
  "Payment",
  "AuditLog",
  "ReminderLog",
];

describe("Phase 2A entities vs MembersPaymentsCharges migration", () => {
  it("index names and primary keys match with zero drift", async () => {
    const sql: string[] = [];
    await new MembersPaymentsCharges1765100000000().up({
      query: async (q: string) => {
        sql.push(q);
        return [];
      },
    } as never);

    const migrationIndexes = new Map<string, boolean>();
    for (const q of sql) {
      // Partial unique indexes (WHERE …) are migration-only — TypeORM metadata cannot express them.
      if (/\bWHERE\b/i.test(q)) continue;
      const m = q.match(/CREATE (UNIQUE )?INDEX "([^"]+)"/);
      if (m) migrationIndexes.set(m[2], Boolean(m[1]));
    }
    const migrationPks = sql.flatMap((q) =>
      [...q.matchAll(/CONSTRAINT "([^"]+_pkey)"/g)].map((m) => m[1]),
    );

    const ds = new DataSource(createTypeOrmOptions());
    await (ds as unknown as { buildMetadatas(): Promise<void> }).buildMetadatas();

    const entityIndexes = new Map<string, boolean>();
    const entityPks: string[] = [];
    for (const meta of ds.entityMetadatas.filter((m) => PHASE_2A_TABLES.includes(m.tableName))) {
      for (const index of meta.indices) {
        if (index.name) entityIndexes.set(index.name, index.isUnique);
      }
      entityPks.push(ds.namingStrategy.primaryKeyName(meta.tableName, ["id"]));
    }

    // Entity metadata must declare every migration index (including partial uniques).
    for (const [name, unique] of migrationIndexes) {
      expect(entityIndexes.has(name), `missing entity index ${name}`).toBe(true);
      expect(entityIndexes.get(name), `uniqueness of ${name}`).toBe(unique);
    }
    expect(entityPks.sort()).toEqual(migrationPks.sort());
  });
});
