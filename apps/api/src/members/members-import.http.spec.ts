import "reflect-metadata";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RedisService } from "../redis/redis.service";
import { MembersImportController } from "./members-import.controller";
import { IMPORT_RATE_LIMITED } from "./members-import.constants";
import { MembersImportService } from "./members-import.service";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("../auth/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("better-auth/node", () => ({ fromNodeHeaders: (headers: unknown) => headers }));

describe("members import over HTTP", () => {
  let app: INestApplication;
  const service = {
    buildTemplate: vi.fn(),
    preview: vi.fn(),
    commit: vi.fn(),
    parseOptionsJson: vi.fn((raw?: string) => (raw ? JSON.parse(raw) : {})),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [MembersImportController],
      providers: [
        Reflector,
        AdminGuard,
        PermissionGuard,
        { provide: MembersImportService, useValue: service },
        { provide: RedisService, useValue: { client: null } },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    getSession.mockResolvedValue({
      user: { id: "sa-1", role: "SUPER_ADMIN", mustChangePassword: false },
      session: { authMethod: "passkey" },
    });
    service.buildTemplate.mockResolvedValue({
      buffer: Buffer.from("PK"),
      filename: "modelo-atletas-vh.xlsx",
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    service.preview.mockResolvedValue({ totalRows: 0, rows: [], counts: { ready: 0, duplicate: 0, error: 0 } });
    service.commit.mockResolvedValue({
      totalRows: 0,
      importedCount: 0,
      skippedDuplicates: 0,
      errorCount: 0,
      results: [],
    });
  });

  it("requires session and clube.atletas", async () => {
    getSession.mockResolvedValue(null);
    expect((await request(app.getHttpServer()).get("/api/admin/members/import/template")).status).toBe(401);
    getSession.mockResolvedValue({
      user: { id: "e", role: "EDITOR", mustChangePassword: false },
      session: { authMethod: "passkey" },
    });
    expect((await request(app.getHttpServer()).get("/api/admin/members/import/template")).status).toBe(403);
  });

  it("downloads the template for SUPER_ADMIN", async () => {
    const res = await request(app.getHttpServer()).get("/api/admin/members/import/template");
    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toContain("modelo-atletas-vh.xlsx");
  });

  it("rate limits commit per user (429)", async () => {
    getSession.mockResolvedValue({
      user: { id: "burst-import", role: "SUPER_ADMIN", mustChangePassword: false },
      session: { authMethod: "passkey" },
    });
    let last = 0;
    let body: { message?: string } = {};
    for (let i = 0; i < 11; i += 1) {
      const res = await request(app.getHttpServer())
        .post("/api/admin/members/import/commit")
        .attach("file", Buffer.from("Nome completo;Modalidades\nA;Muay Thai\n"), "a.csv")
        .field("options", JSON.stringify({ duplicatePolicy: "skip" }));
      last = res.status;
      body = res.body;
    }
    expect(last).toBe(429);
    expect(body.message).toBe(IMPORT_RATE_LIMITED);
  });

  it("rate limits preview per user (429 after 30)", async () => {
    getSession.mockResolvedValue({
      user: { id: "burst-preview", role: "SUPER_ADMIN", mustChangePassword: false },
      session: { authMethod: "passkey" },
    });
    let last = 0;
    let body: { message?: string } = {};
    for (let i = 0; i < 31; i += 1) {
      const res = await request(app.getHttpServer())
        .post("/api/admin/members/import/preview")
        .attach("file", Buffer.from("Nome completo;Modalidades\nA;Muay Thai\n"), "a.csv")
        .field("options", JSON.stringify({}));
      last = res.status;
      body = res.body;
    }
    expect(last).toBe(429);
    expect(body.message).toBe(IMPORT_RATE_LIMITED);
  });
});
