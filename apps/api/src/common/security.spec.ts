import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Controller, Get, INestApplication, InternalServerErrorException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import helmet from "helmet";
import request from "supertest";
import { QueryFailedError } from "typeorm";
import { API_HELMET_OPTIONS, permissionsPolicy, resolveCorsOrigins } from "./security";

@Controller("api/probe")
class ProbeController {
  @Get()
  ok() {
    return { ok: true };
  }

  @Get("boom")
  boom() {
    throw new Error("connect ECONNREFUSED postgres://user:secret@db:5432 DATABASE_URL");
  }

  @Get("sql")
  sql() {
    throw new QueryFailedError('SELECT * FROM "User" WHERE password = $1', ["x"], new Error("syntax"));
  }

  @Get("http")
  http() {
    throw new InternalServerErrorException();
  }
}

describe("API security headers and error hygiene", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [ProbeController] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.use(helmet(API_HELMET_OPTIONS));
    app.use(permissionsPolicy);
    app.enableCors({ origin: ["https://vh.example"], credentials: true });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("sends nosniff, deny framing, a deny-all CSP, a referrer policy and Permissions-Policy", async () => {
    const res = await request(app.getHttpServer()).get("/api/probe");
    expect(res.status).toBe(200);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBe("DENY");
    expect(res.headers["content-security-policy"]).toContain("default-src 'none'");
    expect(res.headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(res.headers["referrer-policy"]).toBe("no-referrer");
    expect(res.headers["permissions-policy"]).toContain("camera=()");
    expect(res.headers["strict-transport-security"]).toContain("max-age=31536000");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("CORS reflects only an allowed origin, never *", async () => {
    const allowed = await request(app.getHttpServer())
      .get("/api/probe")
      .set("Origin", "https://vh.example");
    expect(allowed.headers["access-control-allow-origin"]).toBe("https://vh.example");
    expect(allowed.headers["access-control-allow-credentials"]).toBe("true");

    const other = await request(app.getHttpServer())
      .get("/api/probe")
      .set("Origin", "https://evil.example");
    expect(other.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it.each(["/api/probe/boom", "/api/probe/sql", "/api/probe/http"])(
    "%s → generic 500 without stack, SQL or env names",
    async (path) => {
      const res = await request(app.getHttpServer()).get(path);
      expect(res.status).toBe(500);
      const body = JSON.stringify(res.body);
      expect(body).not.toMatch(/stack|ECONNREFUSED|secret|DATABASE_URL|SELECT|password/i);
      expect(res.body).toMatchObject({ statusCode: 500 });
    },
  );
});

describe("resolveCorsOrigins", () => {
  it("production: only the site URL", () => {
    expect(
      resolveCorsOrigins({ NODE_ENV: "production", NEXT_PUBLIC_APP_URL: "https://vh.pt" }),
    ).toEqual(["https://vh.pt"]);
  });

  it("production: a wildcard stops the boot", () => {
    expect(() =>
      resolveCorsOrigins({ NODE_ENV: "production", NEXT_PUBLIC_APP_URL: "*" }),
    ).toThrow(/não pode ser \*/);
  });

  it("development: local origins, never *", () => {
    const origins = resolveCorsOrigins({ NODE_ENV: "development", NEXT_PUBLIC_APP_URL: "*" });
    expect(origins).not.toContain("*");
    expect(origins).toContain("http://localhost:3000");
  });
});
