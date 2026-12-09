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
  const withDb = url.replace(/\/([^/?]+)(\?|$)/, `/${dbName}$2`);
  return withDb.replace(/@(localhost|::1)(?=[:/])/i, "@127.0.0.1");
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
    if (!available) {
      if (process.env.CI || SOURCE_URL) {
        throw new Error(
          "Postgres inacessível: os testes da migração SmartBilling não podem ser ignorados quando DATABASE_URL ou CI estão definidos.",
        );
      }
      return;
    }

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
      VALUES ('plan_t2', 'TRAINING', true, 2),
             ('plan_t3', 'TRAINING', true, 3),
             ('plan_t4', 'TRAINING', true, 4),
             ('plan_t5', 'TRAINING', true, 5),
             ('plan_t6', 'TRAINING', true, 6)
    `);
    await ds.query(`
      INSERT INTO "Charge" ("id","memberId","planId","kind","period","amountCents","dueDate","status","createdAt")
      VALUES
        ('c_old','m1','plan_t','TRAINING','2026-01',1000,'2026-01-08','PARTIAL','2026-01-01'),
        ('c_new','m1','plan_t2','TRAINING','2026-01',2000,'2026-01-08','PARTIAL','2026-01-02'),
        ('c_paid','m3','plan_t','TRAINING','2026-02',1000,'2026-02-08','PAID','2026-02-01'),
        ('c_pend','m3','plan_t3','TRAINING','2026-02',2000,'2026-02-08','PENDING','2026-02-02'),
        ('c_part','m3','plan_t4','TRAINING','2026-02',1500,'2026-02-08','PARTIAL','2026-02-03'),
        ('c_w1','m4','plan_t5','TRAINING','2026-03',100,'2026-03-08','WAIVED','2026-03-01'),
        ('c_w2','m4','plan_t6','TRAINING','2026-03',200,'2026-03-08','WAIVED','2026-03-02')
    `);
    await ds.query(`
      INSERT INTO "Payment" ("id","chargeId","memberId","amountCents")
      VALUES ('p1','c_old','m1',500), ('p2','c_new','m1',700),
             ('p_paid','c_paid','m3',1000), ('p_part','c_part','m3',500)
    `);
  }, 60_000);

  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE)`);
      await admin.destroy();
    }
    // Same budget as the setup: dropping the database can take > 10 s on a busy machine.
  }, 60_000);

  async function withRunner<T>(fn: (qr: import("typeorm").QueryRunner) => Promise<T>): Promise<T> {
    const qr = ds.createQueryRunner();
    await qr.connect();
    try {
      return await fn(qr);
    } finally {
      await qr.release();
    }
  }

  it("merges duplicate charges with payments, keeps index, audits merge", async () => {
    if (!available) return;
    const migration = new SmartBilling1766400000000();
    await withRunner((qr) => migration.up(qr));


    const charges = await ds.query(
      `SELECT "id","amountCents","suggestedAmountCents","status"::text AS status,"kind"::text AS kind
       FROM "Charge" WHERE "memberId" = 'm1'`,
    );
    expect(charges).toHaveLength(1);
    expect(charges[0].id).toBe("c_old");
    expect(Number(charges[0].amountCents)).toBe(3000);
    expect(Number(charges[0].suggestedAmountCents)).toBe(3000);
    expect(charges[0].status).toBe("PARTIAL");
    expect(charges[0].kind).toBe("MONTHLY");

    const mixed = await ds.query(
      `SELECT "id","amountCents","suggestedAmountCents","status"::text AS status
       FROM "Charge" WHERE "memberId" = 'm3'`,
    );
    expect(mixed).toHaveLength(1);
    expect(mixed[0].id).toBe("c_paid");
    expect(Number(mixed[0].amountCents)).toBe(4500);
    expect(Number(mixed[0].suggestedAmountCents)).toBe(4500);
    expect(mixed[0].status).toBe("PARTIAL");

    const waived = await ds.query(
      `SELECT "id","amountCents","status"::text AS status FROM "Charge" WHERE "memberId" = 'm4'`,
    );
    expect(waived).toHaveLength(1);
    expect(waived[0].id).toBe("c_w1");
    expect(Number(waived[0].amountCents)).toBe(300);
    expect(waived[0].status).toBe("WAIVED");

    const payments = await ds.query(
      `SELECT "id","chargeId" FROM "Payment" ORDER BY "id"`,
    );
    expect(payments.find((p: { id: string }) => p.id === "p1")?.chargeId).toBe("c_old");
    expect(payments.find((p: { id: string }) => p.id === "p2")?.chargeId).toBe("c_old");
    expect(payments.find((p: { id: string }) => p.id === "p_paid")?.chargeId).toBe("c_paid");
    expect(payments.find((p: { id: string }) => p.id === "p_part")?.chargeId).toBe("c_paid");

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
    async () => {
      if (!available) return;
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
