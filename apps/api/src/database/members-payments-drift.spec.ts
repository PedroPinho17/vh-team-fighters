import "reflect-metadata";
import { beforeAll, describe, expect, it } from "vitest";
import { DataSource, type EntityMetadata } from "typeorm";
import { createTypeOrmOptions, MembersPaymentsCharges1765100000000 } from "@vh/database";

const PHASE_2A_TABLES = ["Plan", "Member", "Charge", "Payment", "AuditLog", "ReminderLog"];

/** Collapse whitespace so multi-line SQL and decorator strings compare equal. */
const norm = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

/**
 * Entity metadata must describe exactly what the migration creates. Anything the
 * entities omit (a CHECK, a partial index, an ON DELETE rule) would be DROPPED or
 * altered by a future `migration:generate` — e.g. silently removing the reminder
 * anti-duplicate indexes.
 */
describe("Phase 2A entities vs MembersPaymentsCharges migration (zero drift)", () => {
  const sql: string[] = [];
  let metas: EntityMetadata[] = [];
  let ds: DataSource;

  beforeAll(async () => {
    await new MembersPaymentsCharges1765100000000().up({
      query: async (q: string) => {
        sql.push(norm(q));
        return [];
      },
    } as never);
    ds = new DataSource(createTypeOrmOptions());
    // Builds metadata only; no database connection is opened.
    await (ds as unknown as { buildMetadatas(): Promise<void> }).buildMetadatas();
    metas = ds.entityMetadatas.filter((m) => PHASE_2A_TABLES.includes(m.tableName));
  });

  it("indexes: same names, uniqueness and partial WHERE clauses", () => {
    const migration = new Map<string, { unique: boolean; where: string }>();
    for (const q of sql) {
      const m = /CREATE (UNIQUE )?INDEX "([^"]+)" ON "[^"]+"\s*\([^)]*\)(?: WHERE (.+))?$/.exec(q);
      if (m) migration.set(m[2], { unique: Boolean(m[1]), where: norm(m[3]) });
    }
    const entity = new Map<string, { unique: boolean; where: string }>();
    for (const meta of metas) {
      for (const index of meta.indices) {
        entity.set(index.name, { unique: index.isUnique, where: norm(index.where) });
      }
    }
    expect(Object.fromEntries(entity)).toEqual(Object.fromEntries(migration));
    // The two anti-duplicate partial indexes specifically.
    expect(entity.get("ReminderLog_charge_due_sent_key")?.where).toContain("'SENT'");
    expect(entity.get("ReminderLog_payment_receipt_sent_key")?.where).toContain("IS NOT NULL");
  });

  it("CHECK constraints: same names and expressions", () => {
    const migration = new Map<string, string>();
    for (const q of sql) {
      for (const m of q.matchAll(/CONSTRAINT "([^"]+_check)" CHECK \((.+?)\)(?:,|\s*\)$)/g)) {
        migration.set(m[1], norm(m[2]));
      }
    }
    const entity = new Map<string, string>();
    for (const meta of metas) {
      for (const check of meta.checks) entity.set(check.name, norm(check.expression));
    }
    expect(Object.fromEntries(entity)).toEqual(Object.fromEntries(migration));
    expect(migration.size).toBe(5);
  });

  it("unique constraints and primary keys match", () => {
    const migrationUniques = sql.flatMap((q) =>
      [...q.matchAll(/CONSTRAINT "([^"]+)" UNIQUE/g)].map((m) => m[1]),
    );
    const entityUniques = metas.flatMap((m) => m.uniques.map((u) => u.name));
    expect(entityUniques.sort()).toEqual(migrationUniques.sort());

    const migrationPks = sql.flatMap((q) =>
      [...q.matchAll(/CONSTRAINT "([^"]+_pkey)"/g)].map((m) => m[1]),
    );
    const entityPks = metas.map((m) => ds.namingStrategy.primaryKeyName(m.tableName, ["id"]));
    expect(entityPks.sort()).toEqual(migrationPks.sort());
  });

  it("foreign keys: same names and ON DELETE rules (financial history is RESTRICT)", () => {
    const migration = new Map<string, string>();
    for (const q of sql) {
      const m = /ADD CONSTRAINT "([^"]+_fkey)" FOREIGN KEY .* ON DELETE (CASCADE|RESTRICT|SET NULL|NO ACTION)/.exec(q);
      if (m) migration.set(m[1], m[2]);
    }
    const entity = new Map<string, string>();
    for (const meta of metas) {
      for (const fk of meta.foreignKeys) entity.set(fk.name, fk.onDelete ?? "NO ACTION");
    }
    expect(Object.fromEntries(entity)).toEqual(Object.fromEntries(migration));
    expect(migration.get("Charge_memberId_fkey")).toBe("RESTRICT");
    expect(migration.get("Payment_memberId_fkey")).toBe("RESTRICT");
  });
});
