import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

/** Stand-in for Garage's web endpoint: answers only for the vh-media bucket Host. */
let server: Server;
let port: number;
const seenHosts: string[] = [];
const seenRanges: Array<string | undefined> = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    seenHosts.push(req.headers.host ?? "");
    seenRanges.push(req.headers.range);
    if (req.headers.host !== "vh-media.web.garage.localhost") {
      res.writeHead(404).end();
      return;
    }
    if (req.url === "/gallery/clip.mp4") {
      const body = "0123456789";
      const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
      if (!match) {
        res.writeHead(200, { "content-type": "video/mp4", "accept-ranges": "bytes" }).end(body);
        return;
      }
      const start = Number(match[1]);
      const end = match[2] ? Number(match[2]) : body.length - 1;
      res
        .writeHead(206, {
          "content-type": "video/mp4",
          "accept-ranges": "bytes",
          "content-range": `bytes ${start}-${end}/${body.length}`,
          "content-length": String(end - start + 1),
        })
        .end(body.slice(start, end + 1));
      return;
    }
    if (req.url === "/home/hero.webp") {
      res.writeHead(200, { "content-type": "image/webp", etag: '"abc"' }).end("WEBP");
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

afterEach(() => {
  vi.unstubAllEnvs();
  seenHosts.length = 0;
  seenRanges.length = 0;
});

function call(key: string[], headers: Record<string, string> = {}) {
  return GET(new Request(`http://127.0.0.1:3000/media/${key.join("/")}`, { headers }), {
    params: Promise.resolve({ key }),
  });
}

describe("GET /media/[...key]", () => {
  it("forwards to Garage at 127.0.0.1 with the bucket Host header", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_S3_PUBLIC_URL", `http://vh-media.web.garage.localhost:${port}`);
    const res = await call(["home", "hero.webp"]);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/webp");
    expect(res.headers.get("etag")).toBe('"abc"');
    expect(await res.text()).toBe("WEBP");
    expect(seenHosts).toEqual(["vh-media.web.garage.localhost"]);
  });

  it("forwards a byte range for videos and answers 206 with Content-Range", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_S3_PUBLIC_URL", `http://vh-media.web.garage.localhost:${port}`);
    const res = await call(["gallery", "clip.mp4"], { range: "bytes=2-5" });
    expect(res.status).toBe(206);
    expect(res.headers.get("content-range")).toBe("bytes 2-5/10");
    expect(res.headers.get("accept-ranges")).toBe("bytes");
    expect(await res.text()).toBe("2345");
    expect(seenRanges).toEqual(["bytes=2-5"]);
  });

  it("drops a malformed range header", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_S3_PUBLIC_URL", `http://vh-media.web.garage.localhost:${port}`);
    const res = await call(["gallery", "clip.mp4"], { range: "bytes=0-1, 4-5" });
    expect(res.status).toBe(200);
    expect(seenRanges).toEqual([undefined]);
  });

  it("passes Garage's 404 through without a body", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_S3_PUBLIC_URL", `http://vh-media.web.garage.localhost:${port}`);
    const res = await call(["home", "missing.webp"]);
    expect(res.status).toBe(404);
  });

  it("answers 404 for unsafe keys without calling Garage", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_S3_PUBLIC_URL", `http://vh-media.web.garage.localhost:${port}`);
    const res = await call(["..", "secret"]);
    expect(res.status).toBe(404);
    expect(seenHosts).toEqual([]);
  });

  it("answers 502 with a pt-PT hint when Garage is not running", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_S3_PUBLIC_URL", "http://vh-media.web.garage.localhost:1");
    const res = await call(["home", "hero.webp"]);
    expect(res.status).toBe(502);
    expect(await res.text()).toContain("pnpm docker:up");
  });

  it("is a 404 in production builds", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_S3_PUBLIC_URL", `http://vh-media.web.garage.localhost:${port}`);
    const res = await call(["home", "hero.webp"]);
    expect(res.status).toBe(404);
    expect(seenHosts).toEqual([]);
  });

  it("is a 404 when media lives on R2/S3", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_S3_PUBLIC_URL", "https://pub-abc.r2.dev");
    const res = await call(["home", "hero.webp"]);
    expect(res.status).toBe(404);
  });
});
