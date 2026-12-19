import "reflect-metadata";
import { config as loadEnv } from "dotenv";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DataSource, type DataSourceOptions } from "typeorm";
import {
  AuditLog,
  BillingSettings,
  Charge,
  ChargeKind,
  ChargeStatus,
  Member,
  MemberModality,
  MemberStatus,
  Modality,
  Payment,
  PaymentMethod,
  Plan,
  createTypeOrmOptions,
} from "@vh/database";
import { AuditService } from "./audit.service";
import { BillingAutomationService } from "./billing-automation.service";
import { chargeStatusFromPaid, lisbonDate, todayLisbonDateString } from "./billing.utils";
import { ChargesService } from "../charges/charges.service";
import type { ModulesService } from "../modules/modules.service";

for (const path of [
  resolve(process.cwd(), "../../.env"),
  resolve(process.cwd(), "../database/.env"),
  resolve(process.cwd(), ".env"),
]) {
  if (existsSync(path)) loadEnv({ path });
}

const SOURCE_URL = process.env.DATABASE_URL ?? "";
const TEST_DB = "vh_billing_concurrency";

function rewriteDatabase(url: string, dbName: string): string {
  const withDb = url.replace(/\/([^/?]+)(\?|$)/, `/${dbName}$2`);
  return withDb.replace(/@(localhost|::1)(?=[:/])/i, "@127.0.0.1");
}

function withoutSecrets(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/postgres(ql)?:\/\//i.test(message)) return "ligação à base de dados falhou";
  return message;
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

function dataSourceFor(url: string): DataSource {
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = url;
  try {
    return new DataSource({
      ...(createTypeOrmOptions() as DataSourceOptions),
      logging: false,
    });
  } finally {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  }
}

describe("billing concurrency against Postgres", () => {
  let admin: DataSource;
  let ds: DataSource;
  let charges: ChargesService;
  let automation: BillingAutomationService;
  let audit: AuditService;
  let available = false;
  const actor = { id: "actor-concurrency", role: "ADMIN" };

  beforeAll(async () => {
    available = await canReachPostgres();
    if (!available) {
      if (process.env.CI || SOURCE_URL) {
        throw new Error(
          "Postgres inacessível: o teste de concorrência de pagamentos não pode ser ignorado quando DATABASE_URL ou CI estão definidos.",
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

    ds = dataSourceFor(rewriteDatabase(SOURCE_URL, TEST_DB));
    try {
      await ds.initialize();
      await ds.runMigrations({ transaction: "each" });
    } catch (error) {
      throw new Error(`Migrações da base de concorrência: ${withoutSecrets(error)}`);
    }

    const modules = { isEnabled: async () => true } as unknown as ModulesService;
    audit = new AuditService(ds.getRepository(AuditLog));
    automation = new BillingAutomationService(
      ds,
      ds.getRepository(BillingSettings),
      ds.getRepository(Member),
      audit,
      modules,
    );
    charges = new ChargesService(
      ds.getRepository(Charge),
      ds.getRepository(Member),
      ds.getRepository(Plan),
      ds.getRepository(Payment),
      ds,
      modules,
      audit,
      automation,
    );
  }, 120_000);

  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE)`);
      await admin.destroy();
    }
  });

  async function seedMember(fullName: string): Promise<Member> {
    return ds.getRepository(Member).save(
      ds.getRepository(Member).create({
        fullName,
        isAthlete: true,
        isMember: false,
        status: MemberStatus.ACTIVE,
      }),
    );
  }

  async function seedCharge(memberId: string, amountCents: number, period: string): Promise<Charge> {
    const due = todayLisbonDateString();
    return ds.getRepository(Charge).save(
      ds.getRepository(Charge).create({
        memberId,
        planId: null,
        kind: ChargeKind.MONTHLY,
        period,
        suggestedAmountCents: amountCents,
        amountCents,
        amountOverridden: false,
        prorationRatio: null,
        dueDate: due,
        status: ChargeStatus.PENDING,
      }),
    );
  }

  async function paidAndStatus(chargeId: string): Promise<{ paid: number; amount: number; status: string }> {
    const rows = await ds.query(
      `SELECT c."amountCents" AS amount, c.status::text AS status,
              COALESCE((SELECT SUM(p."amountCents") FROM "Payment" p WHERE p."chargeId" = c.id), 0)::int AS paid
       FROM "Charge" c WHERE c.id = $1`,
      [chargeId],
    );
    return {
      paid: Number(rows[0].paid),
      amount: Number(rows[0].amount),
      status: String(rows[0].status),
    };
  }

  it("two simultaneous pay-member calls settle the debt exactly once", async () => {
    if (!available) return;
    const member = await seedMember("Pagamento duplo");
    const charge = await seedCharge(member.id, 4000, "2020-01");
    const results = await Promise.allSettled([
      charges.recordMemberPayment(
        { memberId: member.id, amountCents: 4000, method: PaymentMethod.CASH },
        actor,
      ),
      charges.recordMemberPayment(
        { memberId: member.id, amountCents: 4000, method: PaymentMethod.CASH },
        actor,
      ),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    const row = await paidAndStatus(charge.id);
    expect(row.paid).toBe(4000);
    expect(row.amount).toBe(4000);
    expect(row.status).toBe(ChargeStatus.PAID);
    expect(row.status).toBe(chargeStatusFromPaid(row.amount, row.paid));
  }, 60_000);

  it("a recompute racing a payment leaves status consistent with the money received", async () => {
    if (!available) return;
    const member = await seedMember("Recompute a correr");
    const modality = await ds.getRepository(Modality).save(
      ds.getRepository(Modality).create({
        slug: "conc-striking",
        name: "Striking concorrência",
        priceGroupId: "pg_striking",
        published: true,
        order: 0,
      }),
    );
    await ds.getRepository(MemberModality).save(
      ds.getRepository(MemberModality).create({
        memberId: member.id,
        modalityId: modality.id,
      }),
    );
    const period = lisbonDate().yearMonth;
    const charge = await seedCharge(member.id, 2000, period);
    await Promise.allSettled([
      charges.recordMemberPayment(
        { memberId: member.id, amountCents: 2000, method: PaymentMethod.CASH },
        actor,
      ),
      automation.recomputeCurrentMonthly(member.id, undefined, actor),
    ]);
    const row = await paidAndStatus(charge.id);
    expect(row.paid).toBeLessThanOrEqual(row.amount);
    expect(row.status).toBe(chargeStatusFromPaid(row.amount, row.paid));
  }, 60_000);

  it("monthly generation run twice for the same period never duplicates a charge", async () => {
    if (!available) return;
    const member = await seedMember("Mensalidade já gerada");
    await seedCharge(member.id, 3000, "2031-07");
    const count = () =>
      ds.getRepository(Charge).count({ where: { kind: ChargeKind.MONTHLY, period: "2031-07" } });
    const first = await automation.ensureAllMonthlyCharges("2031-07", {});
    const afterFirst = await count();
    const second = await automation.ensureAllMonthlyCharges("2031-07", {});
    expect(second.created).toBe(0);
    expect(second.failed).toBe(0);
    expect(await count()).toBe(afterFirst);
    expect(first.failed).toBe(0);
    expect(await ds.getRepository(Charge).count({ where: { memberId: member.id, period: "2031-07" } })).toBe(1);
  }, 60_000);

  it("monthlyGenerationDone only counts a monthly generation of that period without failures", async () => {
    if (!available) return;
    const generated = (metadata: Record<string, unknown>) =>
      audit.record({ action: "CHARGES_GENERATED", entityType: "Charge", metadata });
    await generated({ period: "2032-01", kind: ChargeKind.MONTHLY, created: 1, skipped: 0, failed: 2 });
    await generated({ period: "2032-02", kind: ChargeKind.MEMBERSHIP, created: 1, skipped: 0, failed: 0 });
    expect(await audit.monthlyGenerationDone("2032-01")).toBe(false);
    expect(await audit.monthlyGenerationDone("2032-02")).toBe(false);
    expect(await audit.monthlyGenerationDone("2032-03")).toBe(false);
    await generated({ period: "2032-01", kind: ChargeKind.MONTHLY, created: 0, skipped: 3, failed: 0 });
    expect(await audit.monthlyGenerationDone("2032-01")).toBe(true);
  }, 60_000);
});
