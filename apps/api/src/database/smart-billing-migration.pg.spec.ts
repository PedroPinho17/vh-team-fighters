import "reflect-metadata";
import { config as loadEnv } from "dotenv";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DataSource } from "typeorm";
import { SmartBilling1766400000000 } from "@vh/database";

for (const path of [
  resolve(process.cwd(), "../../.env"),
  resolve(process.cwd(), "../database/.env"),
  resolve(process.cwd(), ".env"),
]) {
  if (existsSync(path)) loadEnv({ path });
}

const SOURCE_URL = process.env.DATABASE_URL ?? "";
const TEST_DB = "vh_migration_test";

function rewriteDatabase(url: string, dbName: string): string {
  // postgresql://user:pass@host:port/dbname?...
  return url.replace(/\/([^/?]+)(\?|$)/, `/${dbName}$2`);
}

async function canReachPostgres(): Promise<boolean> {
  if (!SOURCE_URL) return false;
  const admin = new DataSource({
    type: "postgres",
    url: rewriteDatabase(SOURCE_URL, "postgres"),
    logging: false,
  });
  try {
    await admin.initialize();
    await admin.destroy();
    return true;
  } catch {
    return false;
  }
}

describe("SmartBilling migration against Postgres", () => {
  let admin: DataSource;
  let ds: DataSource;
  let available = false;

  beforeAll(async () => {
    available = await canReachPostgres();
    if (!available) return;

    admin = new DataSource({
      type: "postgres",
      url: rewriteDatabase(SOURCE_URL, "postgres"),
      logging: false,
    });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE)`);
    await admin.query(`CREATE DATABASE "${TEST_DB}"`);

    ds = new DataSource({
      type: "postgres",
      url: rewriteDatabase(SOURCE_URL, TEST_DB),
      logging: false,
    });
    await ds.initialize();

    // Minimal legacy schema required by SmartBilling up/down.
    await ds.query(`CREATE TYPE "PlanKind" AS ENUM ('TRAINING', 'MEMBERSHIP')`);
    await ds.query(`CREATE TYPE "ChargeStatus" AS ENUM ('PENDING','PAID','PARTIAL','WAIVED')`);
    await ds.query(`CREATE TYPE "ReminderType" AS ENUM ('BEFORE_DUE','OVERDUE','RECEIPT')`);
    await ds.query(`CREATE TYPE "ReminderSendStatus" AS ENUM ('SENT','FAILED')`);
    await ds.query(`
      CREATE TABLE "user" (
        "id" TEXT PRIMARY KEY
      )
    `);
    await ds.query(`
      CREATE TABLE "Plan" (
        "id" TEXT PRIMARY KEY,
        "kind" "PlanKind" NOT NULL,
        "active" BOOLEAN NOT NULL DEFAULT true,
        "sortOrder" INTEGER NOT NULL DEFAULT 0
      )
    `);
    await ds.query(`
      INSERT INTO "Plan" ("id", "kind", "active", "sortOrder")
      VALUES ('plan_t', 'TRAINING', true, 1), ('plan_m', 'MEMBERSHIP', true, 1)
    `);
    await ds.query(`
      CREATE TABLE "Modality" (
        "id" TEXT PRIMARY KEY,
        "slug" TEXT NOT NULL,
        "name" TEXT NOT NULL
      )
    `);
    await ds.query(`
      CREATE TABLE "Charge" (
        "id" TEXT PRIMARY KEY,
        "memberId" TEXT NOT NULL,
        "planId" TEXT NOT NULL REFERENCES "Plan"("id"),
        "kind" "PlanKind" NOT NULL,
        "period" VARCHAR(10) NOT NULL,
        "amountCents" INTEGER NOT NULL,
        "dueDate" DATE NOT NULL,
        "status" "ChargeStatus" NOT NULL,
        "waivedReason" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await ds.query(
      `CREATE INDEX "Charge_kind_period_idx" ON "Charge"("kind", "period")`,
    );
    await ds.query(`
      ALTER TABLE "Charge"
      ADD CONSTRAINT "Charge_memberId_planId_period_key"
      UNIQUE ("memberId", "planId", "period")
    `);
    await ds.query(`
      CREATE TABLE "Payment" (
        "id" TEXT PRIMARY KEY,
        "chargeId" TEXT NOT NULL REFERENCES "Charge"("id") ON DELETE CASCADE,
        "memberId" TEXT NOT NULL,
        "amountCents" INTEGER NOT NULL,
        "method" TEXT NOT NULL DEFAULT 'CASH',
        "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await ds.query(`
      CREATE TABLE "ReminderLog" (
        "id" TEXT PRIMARY KEY,
        "chargeId" TEXT NOT NULL REFERENCES "Charge"("id") ON DELETE CASCADE,
        "type" "ReminderType" NOT NULL,
        "status" "ReminderSendStatus" NOT NULL,
        "paymentId" TEXT
      )
    `);
    await ds.query(`
      CREATE TABLE "AuditLog" (
        "id" TEXT PRIMARY KEY,
        "actorUserId" TEXT,
        "actorRole" TEXT,
        "action" TEXT NOT NULL,
        "entityType" TEXT NOT NULL,
        "entityId" TEXT,
        "metadata" JSONB,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Same member+kind+period after kind remap, different planId (old unique key).
    await ds.query(`
      INSERT INTO "Plan" ("id", "kind", "active", "sortOrder")
      VALUES ('plan_t2', 'TRAINING', true, 2)
    `);
    await ds.query(`
      INSERT INTO "Charge" ("id","memberId","planId","kind","period","amountCents","dueDate","status","createdAt")
      VALUES
        ('c_old','m1','plan_t','TRAINING','2026-01',1000,'2026-01-08','PARTIAL','2026-01-01'),
        ('c_new','m1','plan_t2','TRAINING','2026-01',2000,'2026-01-08','PARTIAL','2026-01-02')
    `);
    await ds.query(`
      INSERT INTO "Payment" ("id","chargeId","memberId","amountCents")
      VALUES ('p1','c_old','m1',500), ('p2','c_new','m1',700)
    `);
  }, 60_000);

  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE)`);
      await admin.destroy();
    }
  });

  async function withRunner<T>(fn: (qr: import("typeorm").QueryRunner) => Promise<T>): Promise<T> {
    const qr = ds.createQueryRunner();
    await qr.connect();
    try {
      return await fn(qr);
    } finally {
      await qr.release();
    }
  }

  it("merges duplicate charges with payments, keeps index, audits merge", async ({ skip }) => {
    if (!available) return skip();
    const migration = new SmartBilling1766400000000();
    await withRunner((qr) => migration.up(qr));


    const charges = await ds.query(
      `SELECT "id","amountCents","kind"::text AS kind FROM "Charge" WHERE "memberId" = 'm1'`,
    );
    expect(charges).toHaveLength(1);
    expect(charges[0].id).toBe("c_old");
    expect(Number(charges[0].amountCents)).toBe(3000);
    expect(charges[0].kind).toBe("MONTHLY");

    const payments = await ds.query(`SELECT "chargeId" FROM "Payment" ORDER BY "id"`);
    expect(payments.every((p: { chargeId: string }) => p.chargeId === "c_old")).toBe(true);

    const audits = await ds.query(
      `SELECT "action" FROM "AuditLog" WHERE "action" = 'CHARGE_MERGED'`,
    );
    expect(audits.length).toBeGreaterThanOrEqual(1);

    const idx = await ds.query(
      `SELECT indexname FROM pg_indexes WHERE tablename = 'Charge' AND indexname = 'Charge_kind_period_idx'`,
    );
    expect(idx).toHaveLength(1);
  }, 30_000);

  it(
    "down refuses while payments exist on REGISTRATION / plan-less charges",
    async ({ skip }) => {
      if (!available) return skip();
      await ds.query(`
      INSERT INTO "Charge" (
        "id","memberId","planId","kind","period","suggestedAmountCents","amountCents",
        "amountOverridden","dueDate","status"
      ) VALUES (
        'c_reg','m2',NULL,'REGISTRATION','INSCRICAO',2500,2500,false,'2026-01-01','PENDING'
      )
    `);
      await ds.query(`
      INSERT INTO "Payment" ("id","chargeId","memberId","amountCents")
      VALUES ('p_reg','c_reg','m2',2500)
    `);

      const migration = new SmartBilling1766400000000();
      await expect(withRunner((qr) => migration.down(qr))).rejects.toThrow(
        /SmartBilling down recusado/,
      );

      await ds.query(`DELETE FROM "Payment" WHERE "id" = 'p_reg'`);
      await ds.query(`DELETE FROM "Charge" WHERE "id" = 'c_reg'`);
      // Clear remaining payments so down can proceed for the index check.
      await ds.query(`DELETE FROM "Payment"`);
      await withRunner((qr) => migration.down(qr));

      const idx = await ds.query(
        `SELECT indexname FROM pg_indexes WHERE tablename = 'Charge' AND indexname = 'Charge_kind_period_idx'`,
      );
      expect(idx).toHaveLength(1);
    },
    30_000,
  );
});
