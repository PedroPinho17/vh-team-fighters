import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { CLIENT_IP_HEADER } from "../common/rate-limit";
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

function get(
  port: number,
  path: string,
  headers: Record<string, string>,
): Promise<{ status: number; body: string; header?: string }> {
  return new Promise((resolve, reject) => {
    http
      .get({ hostname: "127.0.0.1", port, path, headers }, (res) => {
        let body = "";
        res.on("data", (c) => (body += c));
        res.on("end", () =>
          resolve({
            status: res.statusCode ?? 0,
            body,
            header: typeof res.headers["x-test-seen-ip"] === "string"
              ? res.headers["x-test-seen-ip"]
              : undefined,
          }),
        );
      })
      .on("error", reject);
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

  it("overwrites a client-sent x-vh-client-ip and stamps Express req.ip", async () => {
    const app = express();
    app.set("trust proxy", 1);
    mountAuthIpMiddleware(app, 1, (req, res) => {
      res.setHeader("x-test-seen-ip", String(req.headers[CLIENT_IP_HEADER] ?? ""));
      res.status(200).end("ok");
    });
    const { server, port } = await listen(app);
    servers.push(server);

    const res = await get(port, "/api/auth/session", {
      [CLIENT_IP_HEADER]: "9.9.9.9",
      "x-forwarded-for": "1.1.1.1, 2.2.2.2",
    });
    expect(res.status).toBe(200);
    expect(res.header).toBe("2.2.2.2");
    expect(res.header).not.toBe("9.9.9.9");
  });

  it("gives different stamped IPs for different X-Forwarded-For values", async () => {
    const app = express();
    app.set("trust proxy", 1);
    const seen: string[] = [];
    mountAuthIpMiddleware(app, 1, (req, res) => {
      seen.push(String(req.headers[CLIENT_IP_HEADER] ?? ""));
      res.status(200).end("ok");
    });
    const { server, port } = await listen(app);
    servers.push(server);

    await get(port, "/api/auth/ok", { "x-forwarded-for": "10.0.0.1, 203.0.113.10" });
    await get(port, "/api/auth/ok", { "x-forwarded-for": "10.0.0.1, 198.51.100.20" });
    expect(seen[0]).toBe("203.0.113.10");
    expect(seen[1]).toBe("198.51.100.20");
    expect(seen[0]).not.toBe(seen[1]);
  });

  it("with trust proxy 0 ignores XFF and uses the socket address", async () => {
    const app = express();
    app.set("trust proxy", 0);
    mountAuthIpMiddleware(app, 0, (req, res) => {
      res.setHeader("x-test-seen-ip", String(req.headers[CLIENT_IP_HEADER] ?? ""));
      res.status(200).end("ok");
    });
    const { server, port } = await listen(app);
    servers.push(server);

    const res = await get(port, "/api/auth/session", {
      "x-forwarded-for": "1.1.1.1, 2.2.2.2",
    });
    expect(res.header).toBe("127.0.0.1");
  });
});
