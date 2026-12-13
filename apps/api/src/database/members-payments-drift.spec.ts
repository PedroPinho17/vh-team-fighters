import "reflect-metadata";
import { beforeAll, describe, expect, it } from "vitest";
import { DataSource, type EntityMetadata } from "typeorm";
import {
  createTypeOrmOptions,
  MemberLeftAt1770100000000,
  MembersPaymentsCharges1765100000000,
  RegistrationWaiverAndMonthlyFee1766600000000,
  SmartBilling1766400000000,
} from "@vh/database";

const PHASE_2A_TABLES = ["Plan", "Member", "Charge", "Payment", "AuditLog", "ReminderLog"];

const isPhase2aName = (name: string) =>
  PHASE_2A_TABLES.some((t) => name === t || name.startsWith(`${t}_`));

/** Collapse whitespace so multi-line SQL and decorator strings compare equal. */
const norm = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

/**
 * Entity metadata must describe exactly what the migrations create (Phase 2A + SmartBilling).
 * Anything the entities omit would be DROPPED or altered by a future `migration:generate`.
 */
describe("Phase 2A entities vs MembersPaymentsCharges + SmartBilling migrations (zero drift)", () => {
  const sql: string[] = [];
  let metas: EntityMetadata[] = [];
  let ds: DataSource;

  beforeAll(async () => {
    const runner = {
      query: async (q: string) => {
        sql.push(norm(q));
        return [];
      },
    } as never;
    await new MembersPaymentsCharges1765100000000().up(runner);
    await new SmartBilling1766400000000().up(runner);
    await new RegistrationWaiverAndMonthlyFee1766600000000().up(runner);
    await new MemberLeftAt1770100000000().up(runner);
    ds = new DataSource(createTypeOrmOptions());
    await (ds as unknown as { buildMetadatas(): Promise<void> }).buildMetadatas();
    metas = ds.entityMetadatas.filter((m) => PHASE_2A_TABLES.includes(m.tableName));
  });

  it("indexes: same names, uniqueness and partial WHERE clauses", () => {
    const migration = new Map<string, { unique: boolean; where: string }>();
    for (const q of sql) {
      const m = /CREATE (UNIQUE )?INDEX (?:IF NOT EXISTS )?"([^"]+)" ON "[^"]+"\s*\([^)]*\)(?: WHERE (.+))?$/.exec(q);
      if (m && isPhase2aName(m[2])) {
        migration.set(m[2], { unique: Boolean(m[1]), where: norm(m[3]) });
      }
    }
    migration.delete("Charge_memberId_planId_period_key");

    const entity = new Map<string, { unique: boolean; where: string }>();
    for (const meta of metas) {
      for (const index of meta.indices) {
        entity.set(index.name, { unique: index.isUnique, where: norm(index.where) });
      }
    }
    expect(Object.fromEntries(entity)).toEqual(Object.fromEntries(migration));
    expect(entity.get("ReminderLog_charge_due_sent_key")?.where).toContain("'SENT'");
    expect(entity.get("ReminderLog_payment_receipt_sent_key")?.where).toContain("IS NOT NULL");
  });

  it("CHECK constraints: same names and expressions", () => {
    const migration = new Map<string, string>();
    for (const q of sql) {
      for (const m of q.matchAll(/CONSTRAINT "([^"]+_check)" CHECK \((.+?)\)/g)) {
        if (isPhase2aName(m[1])) migration.set(m[1], norm(m[2]));
      }
    }
    const entity = new Map<string, string>();
    for (const meta of metas) {
      for (const check of meta.checks) entity.set(check.name, norm(check.expression));
    }
    expect(Object.fromEntries(entity)).toEqual(Object.fromEntries(migration));
    expect(migration.has("Charge_suggestedAmountCents_check")).toBe(true);
    expect(migration.has("Charge_waiverReason_check")).toBe(true);
    expect(migration.has("Member_monthlyFeeCents_check")).toBe(true);
  });

  it("unique constraints and primary keys match", () => {
    const migrationUniques = new Set(
      sql.flatMap((q) => [...q.matchAll(/CONSTRAINT "([^"]+)" UNIQUE/g)].map((m) => m[1])),
    );
    // Dropped by SmartBilling.
    migrationUniques.delete("Charge_memberId_planId_period_key");

    const entityUniques = metas.flatMap((m) => m.uniques.map((u) => u.name));
    expect(entityUniques.sort()).toEqual([...migrationUniques].sort());

    const migrationPks = sql.flatMap((q) =>
      [...q.matchAll(/CONSTRAINT "([^"]+_pkey)"/g)].map((m) => m[1]),
    );
    // PriceGroup/BillingSettings pkeys are outside PHASE_2A_TABLES.
    const phase2aPks = migrationPks.filter((name) =>
      PHASE_2A_TABLES.some((t) => name.startsWith(`${t}_`)),
    );
    const entityPks = metas.map((m) => ds.namingStrategy.primaryKeyName(m.tableName, ["id"]));
    expect(entityPks.sort()).toEqual(phase2aPks.sort());
  });

  it("foreign keys: same names and ON DELETE rules (financial history is RESTRICT)", () => {
    const migration = new Map<string, string>();
    for (const q of sql) {
      const m =
        /ADD CONSTRAINT "([^"]+_fkey)" FOREIGN KEY .* ON DELETE (CASCADE|RESTRICT|SET NULL|NO ACTION)/.exec(
          q,
        );
      if (m) migration.set(m[1], m[2]);
    }
    // Modality_priceGroupId_fkey is on Modality (Phase 1A + SmartBilling), not Phase 2A tables.
    migration.delete("Modality_priceGroupId_fkey");

    const entity = new Map<string, string>();
    for (const meta of metas) {
      for (const fk of meta.foreignKeys) entity.set(fk.name, fk.onDelete ?? "NO ACTION");
    }
    expect(Object.fromEntries(entity)).toEqual(Object.fromEntries(migration));
    expect(migration.get("Charge_memberId_fkey")).toBe("RESTRICT");
    expect(migration.get("Payment_memberId_fkey")).toBe("RESTRICT");
    expect(migration.get("Charge_overriddenByUserId_fkey")).toBe("SET NULL");
  });
});
