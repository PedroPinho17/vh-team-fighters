import "reflect-metadata";
import { config as loadEnv } from "dotenv";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DataSource } from "typeorm";
import {
  AuditLog,
  Charge,
  ChargeKind,
  ChargeStatus,
  Enrollment,
  Member,
  MemberLeftAt1770100000000,
  MemberStatus,
  Modality,
  Payment,
  PaymentMethod,
  createTypeOrmOptions,
} from "@vh/database";
import { AnalyticsService } from "./analytics.service";

for (const path of [
  resolve(process.cwd(), "../.env"),
  resolve(process.cwd(), "../database/.env"),
  resolve(process.cwd(), ".env"),
]) {
  if (existsSync(path)) loadEnv({ path });
}

const SOURCE_URL = process.env.DATABASE_URL ?? "";
const TEST_DB = "vh_analytics_tz_test";

function rewriteDatabase(url: string, dbName: string): string {
  const withDb = url.replace(/\/([^/?]+)(\?|$)/, `/${dbName}$2`);
  return withDb.replace(/@(localhost|::1)(?=[:/])/i, "@127.0.0.1");
}

async function canReachPostgres(): Promise<boolean> {
  if (!SOURCE_URL) return false;
  const probe = new DataSource({ type: "postgres", url: rewriteDatabase(SOURCE_URL, "postgres"), logging: false });
  try {
    await probe.initialize();
    await probe.destroy();
    return true;
  } catch {
    return false;
  }
}

/** Month boundaries in Lisbon time and the «Saídas por mês» exit date, on a real database. */
describe("Club analytics against Postgres", () => {
  let admin: DataSource;
  let ds: DataSource;
  let service: AnalyticsService;
  let available = false;

  beforeAll(async () => {
    available = await canReachPostgres();
    if (!available) {
      if (process.env.CI || SOURCE_URL) {
        throw new Error(
          "Postgres inacessível: os testes das estatísticas não podem ser ignorados quando DATABASE_URL ou CI estão definidos.",
        );
      }
      return;
    }
    admin = new DataSource({ type: "postgres", url: rewriteDatabase(SOURCE_URL, "postgres"), logging: false });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE)`);
    await admin.query(`CREATE DATABASE "${TEST_DB}"`);
    ds = new DataSource(
      createTypeOrmOptions({ url: rewriteDatabase(SOURCE_URL, TEST_DB), logging: false, migrationsRun: false }) as never,
    );
    await ds.initialize();
    await ds.runMigrations({ transaction: "each" });
    service = new AnalyticsService(
      ds.getRepository(Member),
      ds.getRepository(Payment),
      ds.getRepository(Charge),
      ds.getRepository(Modality),
      ds.getRepository(Enrollment),
      { getSettings: async () => ({ graceDaysBeforeOverdue: 0 }) } as never,
    );
  }, 180_000);

  afterAll(async () => {
    if (!available) return;
    await ds?.destroy();
    await admin.query(`DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE)`);
    await admin.destroy();
  }, 60_000);

  function ins<T extends object>(entity: new () => T, value: Partial<T>): Promise<T> {
    const repo = ds.getRepository(entity);
    return repo.save(repo.create(value as T));
  }

  it("counts a payment at 23:30 UTC on 31 March in April (00:30 in Lisbon, summer time)", async () => {
    if (!available) return;
    const athlete = await ins(Member, { fullName: "Ana", isAthlete: true, status: MemberStatus.ACTIVE, joinedAt: "2026-01-10" });
    const charge = await ins(Charge, {
      memberId: athlete.id,
      kind: ChargeKind.MONTHLY,
      period: "2026-04",
      suggestedAmountCents: 3000,
      amountCents: 3000,
      dueDate: "2026-04-08",
      status: ChargeStatus.PAID,
    });
    // Stored as UTC without time zone, as the API writes it (TZ=UTC).
    await ds.query(
      `INSERT INTO "Payment" (id, "chargeId", "memberId", "amountCents", method, "paidAt")
       VALUES ('pay-tz-1', $1, $2, 3000, $3, '2026-03-31 23:30:00')`,
      [charge.id, athlete.id, PaymentMethod.CASH],
    );
    // And one at 23:30 UTC on 31 January: still January in Lisbon (winter time = UTC).
    await ds.query(
      `INSERT INTO "Payment" (id, "chargeId", "memberId", "amountCents", method, "paidAt")
       VALUES ('pay-tz-2', $1, $2, 1000, $3, '2026-01-31 23:30:00')`,
      [charge.id, athlete.id, PaymentMethod.CASH],
    );

    const april = await service.getClubAnalytics("6", new Date("2026-04-15T12:00:00Z"));
    const byPeriod = new Map(april.revenueBreakdown.map((p) => [p.period, p.paidCents]));
    expect(byPeriod.get("2026-04")).toBe(3000);
    expect(byPeriod.get("2026-03")).toBe(0);
    expect(byPeriod.get("2026-01")).toBe(1000);
    expect(april.kpis.revenueCollectedCents).toBe(3000);

    const march = await service.getClubAnalytics("6", new Date("2026-03-20T12:00:00Z"));
    expect(march.kpis.revenueCollectedCents).toBe(0);
  });

  it("«Saídas por mês» uses leftAt, not the last edit", async () => {
    if (!available) return;
    const left = await ins(Member, {
      fullName: "Rui",
      isAthlete: true,
      status: MemberStatus.LEFT,
      joinedAt: "2025-09-01",
      leftAt: "2026-02-10",
    });
    // A later edit (e.g. a phone number) must not move the exit to May.
    await ds.query(`UPDATE "Member" SET "updatedAt" = '2026-05-03 10:00:00' WHERE id = $1`, [left.id]);
    const rows = await (service as unknown as {
      leftAthletesByMonth(start: string): Promise<Array<{ period: string; count: number }>>;
    }).leftAthletesByMonth("2026-01-01");
    expect(rows).toEqual([{ period: "2026-02", count: 1 }]);
  });

  it("the migration backfills leftAt from the audited exit, else from updatedAt (Lisbon dates)", async () => {
    if (!available) return;
    const audited = await ins(Member, { fullName: "Eva", isAthlete: true, status: MemberStatus.PAUSED, leftAt: null });
    const plain = await ins(Member, { fullName: "Luís", isAthlete: true, status: MemberStatus.LEFT, leftAt: null });
    const active = await ins(Member, { fullName: "Inês", isAthlete: true, status: MemberStatus.ACTIVE, leftAt: null });
    await ds.query(`UPDATE "Member" SET "updatedAt" = '2026-06-30 23:30:00' WHERE id = ANY($1)`, [[audited.id, plain.id]]);
    const audit = ds.getRepository(AuditLog);
    await audit.save(
      audit.create([
        // Exit (ACTIVE → PAUSED), late on 28 Feb UTC = still 28 Feb in Lisbon (winter).
        { action: "MEMBER_UPDATED", entityType: "Member", entityId: audited.id, metadata: { fields: ["status"], statusFrom: "ACTIVE", statusTo: "PAUSED" }, createdAt: new Date("2026-02-28T23:30:00Z") },
        // A later PAUSED → LEFT change is the same exit, not a new one.
        { action: "MEMBER_UPDATED", entityType: "Member", entityId: audited.id, metadata: { fields: ["status"], statusFrom: "PAUSED", statusTo: "LEFT" }, createdAt: new Date("2026-04-02T10:00:00Z") },
      ]),
    );
    const runner = ds.createQueryRunner();
    try {
      await new MemberLeftAt1770100000000().up(runner);
    } finally {
      await runner.release();
    }
    const read = async (id: string) =>
      (await ds.query(`SELECT "leftAt"::text AS "leftAt" FROM "Member" WHERE id = $1`, [id]))[0].leftAt;
    expect(await read(audited.id)).toBe("2026-02-28");
    // 23:30 UTC on 30 June = 00:30 on 1 July in Lisbon (summer time).
    expect(await read(plain.id)).toBe("2026-07-01");
    expect(await read(active.id)).toBeNull();
  });
});
