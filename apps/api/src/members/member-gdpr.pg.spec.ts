import "reflect-metadata";
import { config as loadEnv } from "dotenv";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { DataSource } from "typeorm";
import {
  AuditLog,
  Charge,
  ChargeKind,
  ChargeStatus,
  Enrollment,
  GraduationRank,
  Member,
  MemberGraduation,
  MemberStatus,
  Modality,
  Payment,
  PaymentMethod,
  ReminderLog,
  ReminderSendStatus,
  ReminderType,
  createTypeOrmOptions,
} from "@vh/database";
import { AuditService } from "../billing/audit.service";
import { MemberGdprService } from "./member-gdpr.service";
import { ANONYMISED_TEXT, anonymisedName } from "./member-gdpr";

for (const path of [
  resolve(process.cwd(), "../.env"),
  resolve(process.cwd(), "../database/.env"),
  resolve(process.cwd(), ".env"),
]) {
  if (existsSync(path)) loadEnv({ path });
}

const SOURCE_URL = process.env.DATABASE_URL ?? "";
const TEST_DB = "vh_member_gdpr_test";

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

/** RGPD tools of an athlete on a migrated database: export, consent, anonymisation. */
describe("Member RGPD against Postgres", () => {
  let admin: DataSource;
  let ds: DataSource;
  let service: MemberGdprService;
  let available = false;
  const media = { tryDeleteMemberPhoto: vi.fn(async () => undefined) };
  const redis = { del: vi.fn(async () => 1) };
  const modules = { isEnabled: vi.fn(async () => true) };
  const members = { history: vi.fn(async () => ({ items: [] })) };
  const actor = { id: "u-admin", role: "ADMIN" };

  beforeAll(async () => {
    available = await canReachPostgres();
    if (!available) {
      if (process.env.CI || SOURCE_URL) {
        throw new Error(
          "Postgres inacessível: os testes RGPD dos atletas não podem ser ignorados quando DATABASE_URL ou CI estão definidos.",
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
    service = new MemberGdprService(
      ds,
      modules as never,
      new AuditService(ds.getRepository(AuditLog)),
      members as never,
      media as never,
      redis as never,
    );
  }, 180_000);

  afterAll(async () => {
    if (!available) return;
    await ds?.destroy();
    await admin.query(`DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE)`);
    await admin.destroy();
  }, 60_000);

  // Through create(): the entity hook assigns the id.
  function ins<T extends object>(entity: new () => T, value: Partial<T>): Promise<T> {
    const repo = ds.getRepository(entity);
    return repo.save(repo.create(value as T));
  }

  async function seedAthlete(fullName: string, extra: Partial<Member> = {}) {
    const enrollment = await ins(Enrollment, {
      name: fullName,
      email: "pedido@example.test",
      phone: "912345678",
      message: "Quero treinar",
      privacyConsent: true,
      consentAt: new Date(),
    });
    return ins(Member, {
      fullName,
      email: "atleta@example.test",
      phone: "912000111",
      nif: "123456789",
      birthDate: "2000-01-01",
      guardianName: null,
      isAthlete: true,
      isMember: false,
      status: MemberStatus.ACTIVE,
      notes: "Alergia a amendoins",
      address: "Rua A, 1",
      citizenCardNumber: "12345678 9 ZZ1",
      photoKey: "members/00000000-0000-4000-8000-000000000001.jpg",
      enrollmentId: enrollment.id,
      ...extra,
    });
  }

  it("records consent (guardian for a minor), refuses an athlete's own consent when minor and clears on revoke", async () => {
    if (!available) return;
    const minor = await seedAthlete("Rita Menor", {
      birthDate: "2015-06-01",
      guardianName: "Sofia Mãe",
      enrollmentId: null,
    });
    await expect(
      service.setPublicationConsent(minor.id, { granted: true, role: "SELF" }, actor),
    ).rejects.toThrow(/encarregado/);

    const granted = await service.setPublicationConsent(minor.id, { granted: true }, actor);
    expect(granted).toMatchObject({ publicationConsentBy: "Sofia Mãe", publicationConsentRole: "GUARDIAN" });
    expect(granted.publicationConsentAt).toBeInstanceOf(Date);

    const modality = await ins(Modality, { slug: "karate-gdpr", name: "Karaté" });
    const rank = await ins(GraduationRank, { modalityId: modality.id, name: "Amarelo" });
    await ins(MemberGraduation, {
      memberId: minor.id,
      modalityId: modality.id,
      currentRankId: rank.id,
      showOnPublicPage: true,
    });

    await service.setPublicationConsent(minor.id, { granted: false }, actor);
    const row = await ds.getRepository(Member).findOneByOrFail({ id: minor.id });
    expect(row).toMatchObject({ publicationConsentAt: null, publicationConsentBy: null, publicationConsentRole: null });
    const grad = await ds.getRepository(MemberGraduation).findOneByOrFail({ memberId: minor.id });
    expect(grad.showOnPublicPage).toBe(false);

    const actions = await ds.query(`SELECT action, metadata FROM "AuditLog" WHERE "entityId" = $1 ORDER BY "createdAt"`, [minor.id]);
    expect(actions.map((a: { action: string }) => a.action)).toEqual([
      "MEMBER_PUBLICATION_CONSENT_GRANTED",
      "MEMBER_PUBLICATION_CONSENT_REVOKED",
    ]);
    // The audit never holds the name of who consented.
    expect(JSON.stringify(actions)).not.toContain("Sofia");

    // The database refuses a half-recorded consent.
    await expect(
      ds.query(`UPDATE "Member" SET "publicationConsentAt" = now() WHERE id = $1`, [minor.id]),
    ).rejects.toThrow(/Member_publicationConsent_check/);
  });

  it("exports every record as JSON and CSV and audits the export", async () => {
    if (!available) return;
    const athlete = await seedAthlete("Bruno Exporta");
    const charge = await ins(Charge, {
      memberId: athlete.id,
      kind: ChargeKind.MONTHLY,
      period: "2026-03",
      suggestedAmountCents: 3000,
      amountCents: 3000,
      dueDate: "2026-03-08",
      status: ChargeStatus.PAID,
    });
    await ins(Payment, {
      chargeId: charge.id,
      memberId: athlete.id,
      amountCents: 3000,
      method: PaymentMethod.CASH,
    });

    const json = await service.export(athlete.id, "json", actor);
    expect(json.contentType).toContain("application/json");
    const parsed = JSON.parse(json.body);
    expect(parsed.atleta).toMatchObject({ nomeCompleto: "Bruno Exporta", nif: "123456789", cartaoCidadao: "12345678 9 ZZ1" });
    expect(parsed.cobrancas).toHaveLength(1);
    expect(parsed.pagamentos[0]).toMatchObject({ valorCents: 3000, metodo: "CASH" });

    const csv = await service.export(athlete.id, "csv", actor);
    expect(csv.filename).toMatch(/\.csv$/);
    expect(csv.body).toContain('"atleta";"";"nomeCompleto";"Bruno Exporta"');
    expect(csv.body).toContain('"pagamentos";"1";"valorCents";"3000"');

    await expect(service.export(athlete.id, "xml", actor)).rejects.toThrow(/json ou csv/);
    const audits = await ds.query(
      `SELECT metadata FROM "AuditLog" WHERE action = 'MEMBER_GDPR_EXPORT' AND "entityId" = $1`,
      [athlete.id],
    );
    expect(audits.map((a: { metadata: { format: string } }) => a.metadata.format).sort()).toEqual(["csv", "json"]);
  });

  it("anonymises an archived athlete, keeps the financial history and removes the name from the audit trail", async () => {
    if (!available) return;
    const athlete = await seedAthlete("Carla Anónima", { guardianName: "Duarte Pai" });
    const other = await seedAthlete("Rui Fica", { enrollmentId: null });
    const charge = await ins(Charge, {
      memberId: athlete.id,
      kind: ChargeKind.MONTHLY,
      period: "2026-04",
      suggestedAmountCents: 3000,
      amountCents: 2500,
      amountOverridden: true,
      overrideReason: "Desconto pedido pela Carla Anónima",
      dueDate: "2026-04-08",
      status: ChargeStatus.PAID,
    });
    await ins(Payment, {
      chargeId: charge.id,
      memberId: athlete.id,
      amountCents: 2500,
      method: PaymentMethod.TRANSFER,
      reference: "TRF-0001",
      notes: "Pago pelo pai, Duarte",
    });
    await ins(ReminderLog, {
      chargeId: charge.id,
      type: ReminderType.RECEIPT,
      recipientEmail: "atleta@example.test",
      status: ReminderSendStatus.SENT,
    });
    const audit = ds.getRepository(AuditLog);
    await audit.save(audit.create([
      { action: "MEMBER_CREATED", entityType: "Member", entityId: athlete.id, metadata: { fullName: "Carla Anónima", fields: ["email"] } },
      {
        action: "REGISTRATIONS_BULK",
        entityType: "Registration",
        entityId: null,
        metadata: {
          skipped: [
            { memberId: athlete.id, fullName: "Carla Anónima", reason: "x" },
            { memberId: other.id, fullName: "Rui Fica", reason: "y" },
          ],
        },
      },
      { action: "NOTE", entityType: "Other", entityId: null, metadata: { text: "carla anónima" } },
      { action: "MEMBER_CREATED", entityType: "Member", entityId: other.id, metadata: { fullName: "Rui Fica" } },
    ]));

    await expect(service.anonymise(athlete.id, "Carla Anónima", actor)).rejects.toThrow(/arquivados/);
    await ds.getRepository(Member).update({ id: athlete.id }, { status: MemberStatus.LEFT });
    await expect(service.anonymise(athlete.id, "Outra", actor)).rejects.toThrow(/não coincide/);

    const result = await service.anonymise(athlete.id, " Carla Anónima ", actor);
    expect(result).toMatchObject({ ok: true, charges: 1, payments: 1, auditEntries: 3 });
    expect(media.tryDeleteMemberPhoto).toHaveBeenCalledWith("members/00000000-0000-4000-8000-000000000001.jpg");

    const row = await ds.getRepository(Member).findOneByOrFail({ id: athlete.id });
    expect(row).toMatchObject({
      fullName: anonymisedName(athlete.id),
      email: null,
      phone: null,
      nif: null,
      birthDate: null,
      guardianName: null,
      notes: null,
      address: null,
      citizenCardNumber: null,
      photoKey: null,
      enrollmentId: null,
      status: MemberStatus.LEFT,
    });
    expect(row.anonymisedAt).toBeInstanceOf(Date);

    // Financial history stays, without free text.
    const [c] = await ds.getRepository(Charge).findBy({ memberId: athlete.id });
    expect(c).toMatchObject({ amountCents: 2500, overrideReason: ANONYMISED_TEXT });
    const [p] = await ds.getRepository(Payment).findBy({ memberId: athlete.id });
    expect(p).toMatchObject({ amountCents: 2500, reference: "TRF-0001", notes: ANONYMISED_TEXT });
    const [r] = await ds.getRepository(ReminderLog).findBy({ chargeId: charge.id });
    expect(r.recipientEmail).toMatch(/@anon\.vh\.local$/);
    const enrollment = await ds.getRepository(Enrollment).findOneByOrFail({ id: athlete.enrollmentId! });
    expect(enrollment).toMatchObject({ name: "Apagado (RGPD)", phone: null, message: null });
    expect(enrollment.erasedAt).toBeInstanceOf(Date);

    const auditText = JSON.stringify(await ds.query(`SELECT metadata FROM "AuditLog"`));
    expect(auditText).not.toMatch(/Carla/i);
    expect(auditText).not.toContain("Duarte");
    expect(auditText).toContain("Rui Fica");
    const last = await ds.query(
      `SELECT metadata FROM "AuditLog" WHERE action = 'MEMBER_ANONYMISED' AND "entityId" = $1`,
      [athlete.id],
    );
    expect(last).toHaveLength(1);

    await expect(service.anonymise(athlete.id, anonymisedName(athlete.id), actor)).rejects.toThrow(/já foi anonimizado/);
    await expect(service.setPublicationConsent(athlete.id, { granted: true, by: "X" }, actor)).rejects.toThrow(
      /já foi anonimizado/,
    );
  });

  it("404 for an unknown athlete and 403 with both modules off", async () => {
    if (!available) return;
    await expect(service.export("00000000-0000-4000-8000-0000000000ff", "json", actor)).rejects.toThrow(/não encontrado/);
    modules.isEnabled.mockResolvedValue(false);
    await expect(service.anonymise("x", "Nome", actor)).rejects.toThrow(/desativados/);
    modules.isEnabled.mockResolvedValue(true);
  });
});
