import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { CLIENT_IP_HEADER } from "../common/rate-limit";
import { applyApiSecurityHeaders } from "../common/security";
import { mountAuthIpMiddleware } from "./auth-ip.middleware";

function listen(app: express.Express): Promise<{ server: http.Server; port: number }> {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address() as AddressInfo;
      resolve({ server, port: addr.port });
    });
    server.on("error", reject);
  });
}

function request(
  port: number,
  method: "GET" | "POST",
  path: string,
  headers: Record<string, string>,
): Promise<{ status: number; body: string; header?: string; headers: http.IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { hostname: "127.0.0.1", port, path, method, headers },
      (res) => {
        let body = "";
        res.on("data", (c) => (body += c));
        res.on("end", () =>
          resolve({
            status: res.statusCode ?? 0,
            body,
            headers: res.headers,
            header:
              typeof res.headers["x-test-seen-ip"] === "string"
                ? res.headers["x-test-seen-ip"]
                : undefined,
          }),
        );
      },
    );
    req.on("error", reject);
    req.end();
  });
}

describe("mountAuthIpMiddleware", () => {
  const servers: http.Server[] = [];

  afterEach(async () => {
    await Promise.all(
      servers.splice(0).map(
        (s) =>
          new Promise<void>((resolve) => {
            s.close(() => resolve());
          }),
      ),
    );
  });

  it("overwrites a client-sent x-vh-client-ip and stamps Express req.ip on /api/auth", async () => {
    const app = express();
    app.set("trust proxy", 1);
    mountAuthIpMiddleware(app, (req, res) => {
      res.setHeader("x-test-seen-ip", String(req.headers[CLIENT_IP_HEADER] ?? ""));
      res.status(200).end("auth");
    });
    const { server, port } = await listen(app);
    servers.push(server);

    const res = await request(port, "GET", "/api/auth/session", {
      [CLIENT_IP_HEADER]: "9.9.9.9",
      "x-forwarded-for": "1.1.1.1, 2.2.2.2",
    });
    expect(res.status).toBe(200);
    expect(res.body).toBe("auth");
    expect(res.header).toBe("2.2.2.2");
    expect(res.header).not.toBe("9.9.9.9");
  });

  it("sends API security headers and no X-Powered-By on /api/auth responses", async () => {
    const app = express();
    app.set("trust proxy", 1);
    applyApiSecurityHeaders(app);
    mountAuthIpMiddleware(app, (req, res) => {
      res.setHeader("x-test-seen-ip", String(req.headers[CLIENT_IP_HEADER] ?? ""));
      res.status(200).json({ ok: true });
    });
    const { server, port } = await listen(app);
    servers.push(server);

    const res = await request(port, "GET", "/api/auth/get-session", {
      "x-forwarded-for": "1.1.1.1, 2.2.2.2",
    });
    expect(res.status).toBe(200);
    expect(res.header).toBe("2.2.2.2");
    expect(res.headers["x-powered-by"]).toBeUndefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBe("DENY");
    expect(res.headers["strict-transport-security"]).toContain("max-age=31536000");
    expect(res.headers["referrer-policy"]).toBe("no-referrer");
    expect(res.headers["permissions-policy"]).toContain("camera=()");
    expect(res.headers["content-security-policy"]).toContain("default-src 'none'");
  });

  it("stamps IP on non-auth paths and does not call the auth handler", async () => {
    const app = express();
    app.set("trust proxy", 1);
    let authCalls = 0;
    mountAuthIpMiddleware(app, (_req, res) => {
      authCalls += 1;
      res.status(200).end("auth");
    });
    app.post("/api/me/change-password", (req, res) => {
      res.setHeader("x-test-seen-ip", String(req.headers[CLIENT_IP_HEADER] ?? ""));
      res.status(200).end("next");
    });
    const { server, port } = await listen(app);
    servers.push(server);

    const res = await request(port, "POST", "/api/me/change-password", {
      [CLIENT_IP_HEADER]: "9.9.9.9",
      "x-forwarded-for": "1.1.1.1, 2.2.2.2",
    });
    expect(res.status).toBe(200);
    expect(res.body).toBe("next");
    expect(res.header).toBe("2.2.2.2");
    expect(authCalls).toBe(0);
  });

  it("does not treat /api/authx as Better Auth", async () => {
    const app = express();
    app.set("trust proxy", 1);
    let authCalls = 0;
    mountAuthIpMiddleware(app, (_req, res) => {
      authCalls += 1;
      res.status(200).end("auth");
    });
    app.get("/api/authx", (req, res) => {
      res.setHeader("x-test-seen-ip", String(req.headers[CLIENT_IP_HEADER] ?? ""));
      res.status(200).end("other");
    });
    const { server, port } = await listen(app);
    servers.push(server);

    const res = await request(port, "GET", "/api/authx", {
      "x-forwarded-for": "10.0.0.1, 203.0.113.10",
    });
    expect(res.body).toBe("other");
    expect(res.header).toBe("203.0.113.10");
    expect(authCalls).toBe(0);
  });

  it("routes /api/auth and /api/auth/sign-in/email to the auth handler with trusted IP", async () => {
    const app = express();
    app.set("trust proxy", 1);
    const seen: string[] = [];
    mountAuthIpMiddleware(app, (req, res) => {
      seen.push(`${req.path}:${String(req.headers[CLIENT_IP_HEADER] ?? "")}`);
      res.status(200).end("auth");
    });
    const { server, port } = await listen(app);
    servers.push(server);

    await request(port, "GET", "/api/auth", {
      [CLIENT_IP_HEADER]: "8.8.8.8",
      "x-forwarded-for": "10.0.0.1, 203.0.113.10",
    });
    await request(port, "POST", "/api/auth/sign-in/email", {
      [CLIENT_IP_HEADER]: "8.8.8.8",
      "x-forwarded-for": "10.0.0.1, 198.51.100.20",
    });
    expect(seen).toEqual([
      "/api/auth:203.0.113.10",
      "/api/auth/sign-in/email:198.51.100.20",
    ]);
  });

  it("with trust proxy 0 ignores XFF and uses the socket address", async () => {
    const app = express();
    app.set("trust proxy", 0);
    mountAuthIpMiddleware(app, (req, res) => {
      res.setHeader("x-test-seen-ip", String(req.headers[CLIENT_IP_HEADER] ?? ""));
      res.status(200).end("auth");
    });
    const { server, port } = await listen(app);
    servers.push(server);

    const res = await request(port, "GET", "/api/auth/session", {
      "x-forwarded-for": "1.1.1.1, 2.2.2.2",
    });
    expect(res.header).toBe("127.0.0.1");
  });
});
