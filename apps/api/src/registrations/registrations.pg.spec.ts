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
  ChargeWaiverReason,
  Member,
  MemberModality,
  MemberStatus,
  Modality,
  Payment,
  PaymentMethod,
  Plan,
  REGISTRATION_PERIOD,
  ReminderLog,
  createTypeOrmOptions,
} from "@vh/database";
import { AuditService } from "../billing/audit.service";
import { BillingAutomationService } from "../billing/billing-automation.service";
import { lisbonDate, todayLisbonDateString } from "../billing/billing.utils";
import { ChargesService } from "../charges/charges.service";
import type { ModulesService } from "../modules/modules.service";
import { RemindersService } from "../reminders/reminders.service";
import { RegistrationsService } from "./registrations.service";

for (const path of [
  resolve(process.cwd(), "../../.env"),
  resolve(process.cwd(), "../database/.env"),
  resolve(process.cwd(), ".env"),
]) {
  if (existsSync(path)) loadEnv({ path });
}

const SOURCE_URL = process.env.DATABASE_URL ?? "";
const TEST_DB = "vh_registrations_pg";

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
  const probe = new DataSource({ type: "postgres", url: rewriteDatabase(SOURCE_URL, "postgres"), logging: false });
  try {
    await probe.initialize();
    await probe.destroy();
    return true;
  } catch {
    return false;
  }
}

function dataSourceFor(url: string): DataSource {
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = url;
  try {
    return new DataSource({ ...(createTypeOrmOptions() as DataSourceOptions), logging: false });
  } finally {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  }
}

/**
 * «Inscritos» against a real Postgres: status derivation in SQL, the «Anterior à app»
 * marking (single / bulk / undo) and the billing guarantees of a WAIVED registration —
 * never paid, never revenue, never reminded, never reopened or recreated.
 */
describe("«Inscritos» against Postgres", () => {
  let admin: DataSource;
  let ds: DataSource;
  let available = false;
  let automation: BillingAutomationService;
  let charges: ChargesService;
  let registrations: RegistrationsService;
  let reminders: RemindersService;
  let modalityId: string;
  const actor = { id: "actor-inscritos", role: "ADMIN" };
  const queue = { add: async () => undefined };

  beforeAll(async () => {
    available = await canReachPostgres();
    if (!available) {
      if (process.env.CI || SOURCE_URL) {
        throw new Error("Postgres inacessível: os testes de «Inscritos» não podem ser ignorados quando DATABASE_URL ou CI estão definidos.");
      }
      return;
    }
    admin = new DataSource({ type: "postgres", url: rewriteDatabase(SOURCE_URL, "postgres"), logging: false });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE)`);
    await admin.query(`CREATE DATABASE "${TEST_DB}"`);
    ds = dataSourceFor(rewriteDatabase(SOURCE_URL, TEST_DB));
    try {
      await ds.initialize();
      await ds.runMigrations({ transaction: "each" });
    } catch (error) {
      throw new Error(`Migrações da base de «Inscritos»: ${withoutSecrets(error)}`);
    }

    const modules = { isEnabled: async () => true } as unknown as ModulesService;
    const audit = new AuditService(ds.getRepository(AuditLog));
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
    registrations = new RegistrationsService(ds, audit, automation);
    reminders = new RemindersService(
      ds.getRepository(Charge),
      ds.getRepository(ReminderLog),
      queue as never,
      modules,
      audit,
      automation,
    );
    const modality = await ds.getRepository(Modality).save(
      ds.getRepository(Modality).create({
        slug: "inscritos-striking",
        name: "Striking inscritos",
        priceGroupId: "pg_striking",
        published: true,
        order: 0,
      }),
    );
    modalityId = modality.id;
  }, 120_000);

  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE)`);
      await admin.destroy();
    }
  });

  async function athlete(fullName: string, status = MemberStatus.ACTIVE): Promise<Member> {
    const member = await ds.getRepository(Member).save(
      ds.getRepository(Member).create({
        fullName,
        email: `${fullName.toLowerCase().replace(/\s+/g, ".")}@exemplo.pt`,
        isAthlete: true,
        isMember: false,
        status,
        joinedAt: "2026-01-10",
      }),
    );
    await ds.getRepository(MemberModality).save(
      ds.getRepository(MemberModality).create({ memberId: member.id, modalityId }),
    );
    return member;
  }

  async function registration(
    memberId: string,
    status: ChargeStatus,
    amountCents = 2500,
    waiverReason: ChargeWaiverReason | null = null,
  ): Promise<Charge> {
    return ds.getRepository(Charge).save(
      ds.getRepository(Charge).create({
        memberId,
        planId: null,
        kind: ChargeKind.REGISTRATION,
        period: REGISTRATION_PERIOD,
        suggestedAmountCents: 2500,
        amountCents,
        amountOverridden: false,
        prorationRatio: null,
        dueDate: "2026-01-10",
        status,
        waiverReason,
      }),
    );
  }

  async function pay(charge: Charge, amountCents: number): Promise<void> {
    await ds.getRepository(Payment).save(
      ds.getRepository(Payment).create({
        chargeId: charge.id,
        memberId: charge.memberId,
        amountCents,
        method: PaymentMethod.CASH,
        paidAt: new Date("2026-02-01T10:00:00Z"),
      }),
    );
  }

  async function registrationOf(memberId: string): Promise<Charge[]> {
    return ds.getRepository(Charge).findBy({ memberId, kind: ChargeKind.REGISTRATION });
  }

  it("derives Paga / Por pagar / Anterior à app / Isenta / Sem registo in SQL, with summary and filters", async () => {
    if (!available) return;
    const paid = await athlete("Ana Paga");
    await pay(await registration(paid.id, ChargeStatus.PAID), 2500);
    const partial = await athlete("Bruno Parcial");
    await pay(await registration(partial.id, ChargeStatus.PARTIAL), 1000);
    const owed = await athlete("Carla Devedora", MemberStatus.PAUSED);
    await registration(owed.id, ChargeStatus.PENDING);
    const legacy = await athlete("Duarte Antigo");
    await registration(legacy.id, ChargeStatus.WAIVED, 0, ChargeWaiverReason.LEGACY);
    const exempt = await athlete("Eva Isenta");
    await registration(exempt.id, ChargeStatus.WAIVED, 0, ChargeWaiverReason.OTHER);
    await athlete("Filipe Sem Registo");

    const all = await registrations.list({ status: "all" });
    const byName = Object.fromEntries(all.items.map((r) => [r.fullName, r]));
    expect(byName["Ana Paga"]).toMatchObject({ registrationStatus: "PAID", owedCents: 0 });
    expect(byName["Ana Paga"].paidAt).not.toBeNull();
    expect(byName["Bruno Parcial"]).toMatchObject({ registrationStatus: "OWED", owedCents: 1500 });
    expect(byName["Carla Devedora"]).toMatchObject({ registrationStatus: "OWED", owedCents: 2500 });
    expect(byName["Duarte Antigo"]).toMatchObject({ registrationStatus: "LEGACY", owedCents: 0 });
    expect(byName["Eva Isenta"]).toMatchObject({ registrationStatus: "EXEMPT", owedCents: 0 });
    expect(byName["Filipe Sem Registo"]).toMatchObject({ registrationStatus: "NONE", chargeId: null });
    expect(byName["Ana Paga"].modalities).toEqual([{ id: modalityId, name: "Striking inscritos" }]);
    expect(all.summary).toEqual({ total: 6, paid: 1, owed: 2, owedCents: 4000, legacy: 1, exempt: 1, none: 1 });

    const owedOnly = await registrations.list({ status: "owed" });
    expect(owedOnly.items.map((r) => r.fullName)).toEqual(["Bruno Parcial", "Carla Devedora"]);
    expect(owedOnly.total).toBe(2);
    const paused = await registrations.list({ status: "owed", memberStatus: MemberStatus.PAUSED });
    expect(paused.items.map((r) => r.fullName)).toEqual(["Carla Devedora"]);
    const search = await registrations.list({ search: "isenta" });
    expect(search.items.map((r) => r.fullName)).toEqual(["Eva Isenta"]);
    const otherModality = await registrations.list({ modalityId: "00000000-0000-0000-0000-000000000000" });
    expect(otherModality.total).toBe(0);
  }, 60_000);

  it("exports CSV (BOM, ';', 25,00) and a PDF of the current filter", async () => {
    if (!available) return;
    const csv = await registrations.exportFile("csv", { status: "owed" }, actor, new Date("2026-12-08T12:00:00Z"));
    expect(csv.filename).toBe("inscritos-por-pagar-2026-12-08.csv");
    const text = csv.buffer.toString("utf8");
    expect(text.startsWith("﻿")).toBe(true);
    expect(text).toContain("Nome;Estado do atleta;Modalidades;Data de entrada;Inscrição;Valor em falta (EUR)");
    expect(text).toContain("Carla Devedora;");
    expect(text).toContain(";25,00;");
    const pdf = await registrations.exportFile("pdf", { status: "owed" }, actor, new Date("2026-12-08T12:00:00Z"));
    expect(pdf.buffer.subarray(0, 5).toString()).toBe("%PDF-");
  }, 60_000);

  it("marks one athlete as anterior à app: PENDING → WAIVED+LEGACY, none → 0,00 €, paid / partial refused", async () => {
    if (!available) return;
    const pending = await athlete("Gil Pendente");
    const charge = await registration(pending.id, ChargeStatus.PENDING);
    expect(await registrations.markLegacy(pending.id, actor)).toEqual({ changed: true, memberId: pending.id });
    const after = await ds.getRepository(Charge).findOneByOrFail({ id: charge.id });
    expect(after.status).toBe(ChargeStatus.WAIVED);
    expect(after.waiverReason).toBe(ChargeWaiverReason.LEGACY);
    expect(await registrations.markLegacy(pending.id, actor)).toEqual({ changed: false, memberId: pending.id });

    const none = await athlete("Helena Nova");
    await registrations.markLegacy(none.id, actor);
    const created = await registrationOf(none.id);
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      status: ChargeStatus.WAIVED,
      waiverReason: ChargeWaiverReason.LEGACY,
      amountCents: 0,
      period: REGISTRATION_PERIOD,
    });

    const partial = await athlete("Igor Parcial");
    await pay(await registration(partial.id, ChargeStatus.PARTIAL), 500);
    await expect(registrations.markLegacy(partial.id, actor)).rejects.toMatchObject({ status: 409 });
    expect((await registrationOf(partial.id))[0].status).toBe(ChargeStatus.PARTIAL);

    await expect(
      registrations.markLegacy("00000000-0000-0000-0000-000000000000", actor),
    ).rejects.toMatchObject({ status: 404 });

    const audits = await ds.getRepository(AuditLog).findBy({ action: "CHARGE_WAIVED" });
    expect(audits.length).toBeGreaterThanOrEqual(2);
  }, 60_000);

  it("bulk marks in one transaction, reporting changed and skipped with reasons", async () => {
    if (!available) return;
    const a = await athlete("João Lote");
    await registration(a.id, ChargeStatus.PENDING);
    const b = await athlete("Kátia Lote");
    const c = await athlete("Luís Lote Pago");
    await pay(await registration(c.id, ChargeStatus.PAID), 2500);

    const res = await registrations.markLegacyBulk([a.id, b.id, c.id, a.id], actor);
    expect(res.changed.map((x) => x.fullName).sort()).toEqual(["João Lote", "Kátia Lote"]);
    expect(res.skipped).toEqual([
      expect.objectContaining({ memberId: c.id, fullName: "Luís Lote Pago", reason: expect.stringMatching(/pagamentos/) }),
    ]);
    expect((await registrationOf(b.id))[0].waiverReason).toBe(ChargeWaiverReason.LEGACY);
    expect(await ds.getRepository(AuditLog).countBy({ action: "REGISTRATIONS_LEGACY_BULK" })).toBe(1);
  }, 60_000);

  it("undo turns WAIVED+LEGACY back into PENDING with the settings fee, only without payments", async () => {
    if (!available) return;
    const m = await athlete("Marta Desfazer");
    await registrations.markLegacy(m.id, actor);
    await registrations.undoLegacy(m.id, actor);
    const [charge] = await registrationOf(m.id);
    expect(charge).toMatchObject({ status: ChargeStatus.PENDING, waiverReason: null, amountCents: 2500 });
    await expect(registrations.undoLegacy(m.id, actor)).rejects.toMatchObject({ status: 409 });

    const exempt = await athlete("Nuno Isento");
    await registration(exempt.id, ChargeStatus.WAIVED, 0, ChargeWaiverReason.OTHER);
    await expect(registrations.undoLegacy(exempt.id, actor)).rejects.toMatchObject({ status: 409 });
  }, 60_000);

  it("WAIVED never takes a payment, never counts as revenue, never gets a reminder, is never reopened", async () => {
    if (!available) return;
    const m = await athlete("Olga Antiga");
    const waived = await registration(m.id, ChargeStatus.WAIVED, 0, ChargeWaiverReason.LEGACY);
    // Also a pending registration-sized amount on a WAIVED row must not leak into totals.
    const exempt = await athlete("Paulo Isento");
    const waivedAmount = await registration(exempt.id, ChargeStatus.WAIVED, 2500, ChargeWaiverReason.OTHER);

    await expect(
      charges.recordPayment(waived.id, { amountCents: 100, method: PaymentMethod.CASH } as never, actor),
    ).rejects.toBeTruthy();
    await expect(
      charges.recordMemberPayment({ memberId: m.id, amountCents: 100, method: PaymentMethod.CASH }, actor),
    ).rejects.toBeTruthy();
    expect(await ds.getRepository(Payment).countBy({ chargeId: waived.id })).toBe(0);

    const summary = await charges.summary({ kind: ChargeKind.REGISTRATION });
    const waivedTotals = summary.byStatus[ChargeStatus.WAIVED];
    expect(waivedTotals.count).toBeGreaterThanOrEqual(2);
    const nonWaived = [ChargeStatus.PENDING, ChargeStatus.PARTIAL, ChargeStatus.PAID].reduce(
      (sum, s) => sum + summary.byStatus[s].amountCents,
      0,
    );
    expect(summary.totals.amountCents).toBe(nonWaived);

    // Make both WAIVED rows "due" and check the reminders run ignores them.
    const today = todayLisbonDateString();
    await ds.getRepository(Charge).update({ id: waived.id }, { dueDate: today });
    await ds.getRepository(Charge).update({ id: waivedAmount.id }, { dueDate: today });
    const dry = await reminders.run({ dryRun: true, daysBeforeDue: 30 });
    const dueIds = await ds.query(
      `SELECT c.id FROM "Charge" c JOIN "Member" m ON m.id = c."memberId"
       WHERE c.status IN ('PENDING','PARTIAL') AND m.status = 'ACTIVE' AND c."dueDate" <= $1::date + 30`,
      [today],
    );
    expect(dry.beforeDue + dry.overdue + dry.skippedNoEmail).toBe(dueIds.length);

    const insert = await ds.transaction((manager) =>
      automation.insertRegistrationCharge(m.id, { mode: "CHARGE" }, manager, actor),
    );
    expect(insert).toBe("skipped");
    const ensure = await ds.transaction((manager) => automation.ensureRegistrationCharge(m.id, manager, actor));
    expect(ensure).toBe("skipped");
    const rows = await registrationOf(m.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: ChargeStatus.WAIVED, waiverReason: ChargeWaiverReason.LEGACY });
  }, 60_000);

  it("the database refuses a waiver reason on a charge that is not WAIVED", async () => {
    if (!available) return;
    const m = await athlete("Quim Check");
    await expect(registration(m.id, ChargeStatus.PENDING, 2500, ChargeWaiverReason.LEGACY)).rejects.toThrow(
      /Charge_waiverReason_check/,
    );
  }, 60_000);

  it("a returning athlete pays only this month's monthly, never a new registration", async () => {
    if (!available) return;
    const m = await athlete("Rita Regressa", MemberStatus.LEFT);
    await registration(m.id, ChargeStatus.WAIVED, 0, ChargeWaiverReason.LEGACY);
    await ds.getRepository(Member).update({ id: m.id }, { status: MemberStatus.ACTIVE });
    await ds.transaction((manager) =>
      automation.ensureBillingForActiveAthlete(m.id, { reactivating: true }, manager, actor),
    );
    const all = await ds.getRepository(Charge).findBy({ memberId: m.id });
    expect(all.filter((c) => c.kind === ChargeKind.REGISTRATION)).toHaveLength(1);
    const monthly = all.filter((c) => c.kind === ChargeKind.MONTHLY);
    expect(monthly).toHaveLength(1);
    expect(monthly[0].period).toBe(lisbonDate().yearMonth);
    expect(monthly[0].amountCents).toBeGreaterThan(0);
  }, 60_000);
});
