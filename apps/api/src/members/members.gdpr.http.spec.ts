import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { MembersController } from "./members.controller";
import { MembersService } from "./members.service";
import { MemberGdprService } from "./member-gdpr.service";
import { AnonymiseMemberDto, PublicationConsentDto } from "./members.dto";

async function errorsOf<T extends object>(cls: new () => T, body: unknown) {
  return (await validate(plainToInstance(cls, body) as object)).map((e) => e.property);
}

describe("RGPD DTOs", () => {
  it("anonymise requires the confirmation name", async () => {
    expect(await errorsOf(AnonymiseMemberDto, {})).toEqual(["confirmName"]);
    expect(await errorsOf(AnonymiseMemberDto, { confirmName: "" })).toEqual(["confirmName"]);
    expect(await errorsOf(AnonymiseMemberDto, { confirmName: "Ana" })).toEqual([]);
  });

  it("consent requires granted and accepts only SELF / GUARDIAN", async () => {
    expect(await errorsOf(PublicationConsentDto, {})).toEqual(["granted"]);
    expect(await errorsOf(PublicationConsentDto, { granted: true, role: "PAI" })).toEqual(["role"]);
    expect(await errorsOf(PublicationConsentDto, { granted: true, by: "x".repeat(201) })).toEqual(["by"]);
    expect(await errorsOf(PublicationConsentDto, { granted: true, role: "GUARDIAN", by: "Marta" })).toEqual([]);
  });
});

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("../auth/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("better-auth/node", () => ({ fromNodeHeaders: (headers: unknown) => headers }));

function asRole(role: string) {
  getSession.mockResolvedValue({
    user: { id: `${role}-1`, role, mustChangePassword: false, active: true },
    session: { authMethod: "passkey" },
  });
}

describe("RGPD routes of an athlete", () => {
  let app: INestApplication;
  const gdpr = { export: vi.fn(), anonymise: vi.fn(), setPublicationConsent: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [MembersController],
      providers: [
        Reflector,
        AdminGuard,
        PermissionGuard,
        { provide: MembersService, useValue: {} },
        { provide: MemberGdprService, useValue: gdpr },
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
    gdpr.export.mockResolvedValue({
      filename: "dados-atleta-m1.csv",
      contentType: "text/csv; charset=utf-8",
      body: '﻿"secao"\r\n',
    });
    gdpr.anonymise.mockResolvedValue({ ok: true });
    gdpr.setPublicationConsent.mockResolvedValue({ publicationConsentRole: "SELF" });
  });

  it("exports as a no-store attachment with the requested format", async () => {
    asRole(UserRole.ADMIN);
    const res = await request(app.getHttpServer()).get("/api/admin/members/m1/gdpr-export?format=csv");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.headers["content-disposition"]).toBe('attachment; filename="dados-atleta-m1.csv"');
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(gdpr.export).toHaveBeenCalledWith("m1", "csv", { id: "ADMIN-1", role: UserRole.ADMIN });
  });

  it("anonymise forwards the confirmation name", async () => {
    asRole(UserRole.PRESIDENT);
    const ok = await request(app.getHttpServer())
      .post("/api/admin/members/m1/anonymise")
      .send({ confirmName: "Ana" });
    expect(ok.status).toBe(201);
    expect(gdpr.anonymise).toHaveBeenCalledWith("m1", "Ana", { id: "PRESIDENT-1", role: UserRole.PRESIDENT });
  });

  it("forwards the consent body", async () => {
    asRole(UserRole.SUPER_ADMIN);
    const server = app.getHttpServer();
    const ok = await request(server)
      .put("/api/admin/members/m1/publication-consent")
      .send({ granted: true, role: "GUARDIAN", by: "Marta" });
    expect(ok.status).toBe(200);
    expect(gdpr.setPublicationConsent).toHaveBeenCalledWith(
      "m1",
      expect.objectContaining({ granted: true, role: "GUARDIAN", by: "Marta" }),
      { id: "SUPER_ADMIN-1", role: UserRole.SUPER_ADMIN },
    );
  });

  it.each([UserRole.EDITOR, UserRole.NONE])("forbids %s on every RGPD route", async (role) => {
    asRole(role);
    const server = app.getHttpServer();
    expect((await request(server).get("/api/admin/members/m1/gdpr-export")).status).toBe(403);
    expect((await request(server).post("/api/admin/members/m1/anonymise").send({ confirmName: "A" })).status).toBe(403);
    expect(
      (await request(server).put("/api/admin/members/m1/publication-consent").send({ granted: false })).status,
    ).toBe(403);
    expect(gdpr.export).not.toHaveBeenCalled();
    expect(gdpr.anonymise).not.toHaveBeenCalled();
    expect(gdpr.setPublicationConsent).not.toHaveBeenCalled();
  });
});
