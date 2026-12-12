import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { getDataSourceToken } from "@nestjs/typeorm";
import request from "supertest";
import { MemberStatus, UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { AuditService } from "../billing/audit.service";
import { BillingAutomationService } from "../billing/billing-automation.service";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { ModulesService } from "../modules/modules.service";
import { RegistrationsController } from "./registrations.controller";
import { BulkLegacyDto } from "./registrations.dto";
import { RegistrationsService } from "./registrations.service";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("../auth/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("better-auth/node", () => ({ fromNodeHeaders: (h: unknown) => h }));

function asRole(role: string) {
  getSession.mockResolvedValue({
    user: { id: `${role}-1`, role, mustChangePassword: false },
    session: { authMethod: "passkey" },
  });
}

const binaryParser = (res: any, cb: (err: Error | null, body: any) => void) => {
  const chunks: Buffer[] = [];
  res.on("data", (c: Buffer) => chunks.push(c));
  res.on("end", () => cb(null, Buffer.concat(chunks)));
};

const rawRows = [
  {
    memberId: "m1",
    fullName: "Ana Silva",
    memberStatus: MemberStatus.ACTIVE,
    joinedAt: "2026-12-01",
    chargeId: "c1",
    amountCents: 2500,
    paidCents: 1000,
    paidAt: null,
    waiverReason: null,
    waiverNote: null,
    registrationStatus: "OWED",
  },
  {
    memberId: "m2",
    fullName: "=Bruno; «antigo»",
    memberStatus: MemberStatus.PAUSED,
    joinedAt: "2019-03-02",
    chargeId: "c2",
    amountCents: 0,
    paidCents: 0,
    paidAt: null,
    waiverReason: "LEGACY",
    waiverNote: null,
    registrationStatus: "LEGACY",
  },
];

describe("«Inscritos» HTTP (roles, module flag, exports)", () => {
  let app: INestApplication;
  const modules = { isEnabled: vi.fn() };
  const audit = { record: vi.fn() };
  const modalityRepo = { findOneBy: vi.fn() };
  const dataSource = {
    query: vi.fn(),
    transaction: vi.fn(),
    getRepository: vi.fn(() => modalityRepo),
  };

  beforeAll(async () => {
    // esbuild (vitest) emits no decorator metadata: declare what tsc would, so the real
    // ValidationPipe checks the bulk body (and its 400s) like in production.
    Reflect.defineMetadata("design:paramtypes", [BulkLegacyDto, Object], RegistrationsController.prototype, "markLegacyBulk");
    const moduleRef = await Test.createTestingModule({
      controllers: [RegistrationsController],
      providers: [
        Reflector,
        AdminGuard,
        PermissionGuard,
        ModuleFlagGuard,
        RegistrationsService,
        { provide: getDataSourceToken(), useValue: dataSource },
        { provide: ModulesService, useValue: modules },
        { provide: AuditService, useValue: audit },
        {
          provide: BillingAutomationService,
          useValue: {
            getSettings: vi.fn().mockResolvedValue({ graceDaysBeforeOverdue: 0 }),
            insertRegistrationCharge: vi.fn(),
          },
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    modules.isEnabled.mockResolvedValue(true);
    modalityRepo.findOneBy.mockResolvedValue({ id: "mod-1", name: "Boxe" });
    dataSource.query.mockImplementation(async (sql: string) => {
      if (sql.includes("GROUP BY \"registrationStatus\"")) {
        return [
          { status: "OWED", count: "1", owed: "1500" },
          { status: "LEGACY", count: "1", owed: "0" },
        ];
      }
      if (sql.includes("SELECT COUNT(*)")) return [{ count: "2" }];
      if (sql.includes('mm."memberId" = ANY($1)')) {
        return [
          { memberId: "m1", id: "mod-1", name: "Boxe" },
          { memberId: "m1", id: "mod-2", name: "Jiu Jitsu" },
        ];
      }
      return rawRows;
    });
    asRole(UserRole.ADMIN);
  });

  const ROUTES = [
    ["get", "/api/admin/registrations"],
    ["get", "/api/admin/registrations/export.csv"],
    ["get", "/api/admin/registrations/export.pdf"],
    ["post", "/api/admin/registrations/legacy"],
    ["post", "/api/admin/registrations/m1/legacy"],
    ["delete", "/api/admin/registrations/m1/legacy"],
  ] as const;

  it.each(
    ROUTES.flatMap(([method, path]) => [UserRole.EDITOR, UserRole.NONE].map((role) => [role, method, path] as const)),
  )("%s → 403 on %s %s", async (role, method, path) => {
    asRole(role);
    const res = await request(app.getHttpServer())[method](path).send({ memberIds: ["m1"] });
    expect(res.status).toBe(403);
    expect(dataSource.query).not.toHaveBeenCalled();
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it.each(ROUTES)("no session → 401 on %s %s", async (method, path) => {
    getSession.mockResolvedValue(null);
    const res = await request(app.getHttpServer())[method](path).send({});
    expect(res.status).toBe(401);
  });

  it.each(ROUTES)("«payments» off → 403 on %s %s", async (method, path) => {
    modules.isEnabled.mockImplementation(async (key: string) => key !== "payments");
    const res = await request(app.getHttpServer())[method](path).send({ memberIds: ["m1"] });
    expect(res.status).toBe(403);
    expect(res.body.message).toBe("O módulo «payments» está desativado.");
    expect(dataSource.query).not.toHaveBeenCalled();
  });

  it("ADMIN lists with the derived status, owed amount, modalities and summary", async () => {
    const res = await request(app.getHttpServer()).get(
      "/api/admin/registrations?status=all&modalityId=mod-1&memberStatus=ACTIVE&search=ana",
    );
    expect(res.status).toBe(200);
    expect(res.body.summary).toEqual({
      total: 2,
      paid: 0,
      owed: 1,
      owedCents: 1500,
      legacy: 1,
      exempt: 0,
      none: 0,
    });
    expect(res.body.items[0]).toMatchObject({
      memberId: "m1",
      registrationStatus: "OWED",
      owedCents: 1500,
      modalities: [
        { id: "mod-1", name: "Boxe" },
        { id: "mod-2", name: "Jiu Jitsu" },
      ],
    });
    expect(res.body.items[1]).toMatchObject({ registrationStatus: "LEGACY", owedCents: 0, waiverReason: "LEGACY" });
    // Filters are positional parameters, never concatenated into the SQL.
    const [sql, params] = dataSource.query.mock.calls[0] as [string, unknown[]];
    expect(sql).not.toContain("ana");
    expect(params).toEqual(["REGISTRATION", "INSCRICAO", "ACTIVE", "mod-1", "%ana%"]);
  });

  it("400 for an unknown status or member status filter", async () => {
    expect((await request(app.getHttpServer()).get("/api/admin/registrations?status=x")).status).toBe(400);
    expect(
      (await request(app.getHttpServer()).get("/api/admin/registrations?memberStatus=GONE")).status,
    ).toBe(400);
  });

  it("CSV: UTF-8 BOM, «;», money as 25,00, formula-safe, file name by filter and date", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/admin/registrations/export.csv?status=owed")
      .buffer(true)
      .parse(binaryParser);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.headers["content-disposition"]).toMatch(
      /attachment; filename="inscritos-por-pagar-\d{4}-\d{2}-\d{2}\.csv"/,
    );
    const text = (res.body as Buffer).toString("utf8");
    expect(text.charCodeAt(0)).toBe(0xfeff);
    const lines = text.slice(1).trimEnd().split("\r\n");
    expect(lines[0]).toBe(
      "Nome;Estado do atleta;Modalidades;Data de entrada;Inscrição;Valor em falta (EUR);Data de pagamento;Motivo da isenção",
    );
    expect(lines[1]).toBe("Ana Silva;Ativo;Boxe, Jiu Jitsu;01/12/2026;Por pagar;15,00;;");
    expect(lines[2]).toBe(`"'=Bruno; «antigo»";Em pausa;;02/03/2019;Anterior à app;0,00;;`);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "REGISTRATIONS_EXPORTED",
        actorUserId: "ADMIN-1",
        metadata: expect.objectContaining({ format: "csv", count: 2, status: "owed" }),
      }),
    );
  });

  it("PDF: application/pdf, non-empty, named after the filter", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/admin/registrations/export.pdf?status=legacy&modalityId=mod-1")
      .buffer(true)
      .parse(binaryParser);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("application/pdf");
    expect(res.headers["content-disposition"]).toMatch(
      /filename="inscritos-anteriores-a-app-\d{4}-\d{2}-\d{2}\.pdf"/,
    );
    const body = res.body as Buffer;
    expect(body.length).toBeGreaterThan(1000);
    expect(body.subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("bulk: 1 to 200 unique ids, validated before the service runs", async () => {
    const tooMany = Array.from({ length: 201 }, (_, i) => `m${i}`);
    for (const body of [{ memberIds: [] }, { memberIds: tooMany }, { memberIds: ["m1", "m1"] }, {}]) {
      const res = await request(app.getHttpServer()).post("/api/admin/registrations/legacy").send(body);
      expect({ body, status: res.status }).toEqual({ body, status: 400 });
      expect(Array.isArray((res.body as { message: unknown }).message)).toBe(true);
    }
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });
});
