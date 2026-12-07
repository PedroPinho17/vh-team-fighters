import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";
import manifest from "../app/manifest";
import { classifySwRequest } from "./pwa/sw-routes";

const publicDir = path.resolve(__dirname, "../../public");
const origin = "https://vh.example";

describe("web app manifest", () => {
  const m = manifest();

  it("has the club identity, lang, start_url and dark theme", () => {
    expect(m).toMatchObject({
      name: "VH Team Fighters",
      short_name: "VH Team",
      lang: "pt-PT",
      display: "standalone",
      background_color: "#0d0f12",
      theme_color: "#0d0f12",
      start_url: "/?source=pwa",
      scope: "/",
    });
  });

  it("lists 192, 512 and maskable icons that exist in public/", () => {
    const icons = m.icons ?? [];
    expect(icons.map((i) => i.sizes)).toEqual(
      expect.arrayContaining(["192x192", "512x512"]),
    );
    expect(icons.some((i) => i.purpose === "maskable")).toBe(true);
    for (const icon of icons) {
      expect(icon.type).toBe("image/png");
      expect(existsSync(path.join(publicDir, icon.src))).toBe(true);
    }
    expect(existsSync(path.join(publicDir, "icons/apple-touch-icon.png"))).toBe(true);
  });

  it("exposes Horários and Contactos shortcuts", () => {
    const urls = (m.shortcuts ?? []).map((s) => s.url);
    expect(urls).toEqual(expect.arrayContaining(["/horarios", "/contactos"]));
  });
});

type FetchHandler = (event: {
  request: {
    url: string;
    method: string;
    mode: string;
    headers?: { get: (k: string) => string | null };
  };
  respondWith: (r: Promise<unknown>) => void;
}) => void;

/** Run public/sw.js in a sandbox and return its fetch listener plus the fakes. */
function loadServiceWorker() {
  const listeners: Record<string, FetchHandler> = {};
  const store = new Map<string, unknown>();
  const cache = {
    addAll: vi.fn(async () => undefined),
    put: vi.fn(async (req: Request | string, res: unknown) => {
      const key = typeof req === "string" ? req : req.url;
      store.set(key, res);
    }),
    match: vi.fn(async (req: Request | string) => {
      const key = typeof req === "string" ? req : req.url;
      if (key === "/offline" || key.endsWith("/offline")) return { offline: true };
      return store.get(key);
    }),
    keys: vi.fn(async () => [...store.keys()].map((url) => ({ url }))),
    delete: vi.fn(async (req: { url: string }) => store.delete(req.url)),
  };
  const offline = { offline: true };
  const caches = {
    open: vi.fn(async () => cache),
    match: vi.fn(async (req: unknown) => (req === "/offline" ? offline : undefined)),
    keys: vi.fn(async () => [`vh-offline-v2`, `vh-static-v2`, "vh-sw-v1-static"]),
    delete: vi.fn(async () => true),
  };
  const fetchMock = vi.fn(
    async (): Promise<{
      ok: boolean;
      type: string;
      clone: () => unknown;
      headers: { get: (k: string) => string | null };
    }> => ({
      ok: true,
      type: "basic",
      clone: () => ({ copy: true }),
      headers: { get: () => null },
    }),
  );
  const self = {
    location: { origin },
    addEventListener: (type: string, fn: FetchHandler) => {
      listeners[type] = fn;
    },
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn() },
  };
  const source = readFileSync(path.join(publicDir, "sw.js"), "utf8");
  vm.runInNewContext(source, {
    self,
    caches,
    fetch: fetchMock,
    URL,
    Response,
    Promise,
    Request: class Request {
      url: string;
      constructor(url: string) {
        this.url = url;
      }
    },
  });
  return { fetchHandler: listeners.fetch, caches, cache, fetchMock, offline, listeners };
}

function dispatch(
  handler: FetchHandler,
  url: string,
  opts: { method?: string; mode?: string } = {},
) {
  const respondWith = vi.fn();
  handler({
    request: { url, method: opts.method ?? "GET", mode: opts.mode ?? "no-cors" },
    respondWith,
  });
  return respondWith;
}

describe("service worker (public/sw.js)", () => {
  it("mirrors classifySwRequest for sensitive and static URLs", () => {
    const cases = [
      { url: `${origin}/api/public/plans`, mode: "navigate" as const },
      { url: `${origin}/admin/pagamentos`, mode: "navigate" as const },
      { url: `${origin}/_next/static/chunks/app.js`, mode: "no-cors" as const },
      { url: `${origin}/icons/icon-192.png`, mode: "no-cors" as const },
      { url: `${origin}/horarios`, mode: "navigate" as const },
      { url: "https://cdn.example/x.js", mode: "no-cors" as const },
    ];
    for (const c of cases) {
      const strategy = classifySwRequest({
        method: "GET",
        url: c.url,
        origin,
        mode: c.mode,
      });
      const { fetchHandler } = loadServiceWorker();
      const respondWith = dispatch(fetchHandler, c.url, { mode: c.mode });
      if (strategy === "bypass") {
        expect(respondWith).not.toHaveBeenCalled();
      } else {
        expect(respondWith).toHaveBeenCalled();
      }
    }
  });

  it("never caches admin navigations; falls back to /offline offline", async () => {
    const { fetchHandler, fetchMock, offline, cache } = loadServiceWorker();
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const respondWith = dispatch(fetchHandler, `${origin}/admin/atletas`, {
      mode: "navigate",
    });
    expect(respondWith).toHaveBeenCalledTimes(1);
    await expect(respondWith.mock.calls[0][0]).resolves.toBe(offline);
    expect(cache.put).not.toHaveBeenCalled();
  });

  it("ignores non-GET requests and other origins", () => {
    const { fetchHandler } = loadServiceWorker();
    expect(
      dispatch(fetchHandler, `${origin}/contactos`, { method: "POST" }),
    ).not.toHaveBeenCalled();
    expect(dispatch(fetchHandler, "https://cdn.example/_next/static/a.js")).not.toHaveBeenCalled();
  });

  it("public navigations go to the network and fall back to /offline", async () => {
    const { fetchHandler, fetchMock, offline, cache } = loadServiceWorker();
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const respondWith = dispatch(fetchHandler, `${origin}/horarios`, { mode: "navigate" });
    expect(respondWith).toHaveBeenCalledTimes(1);
    await expect(respondWith.mock.calls[0][0]).resolves.toBe(offline);
    expect(cache.put).not.toHaveBeenCalled();
  });

  it("caches hashed build assets cache-first", async () => {
    const { fetchHandler, fetchMock, cache } = loadServiceWorker();
    const headers = { get: () => null };
    const response = { ok: true, type: "basic", clone: () => ({ copy: true }), headers };
    fetchMock.mockResolvedValue(response);
    const respondWith = dispatch(fetchHandler, `${origin}/_next/static/chunks/app.js`);
    await expect(respondWith.mock.calls[0][0]).resolves.toBe(response);
    await Promise.resolve();
    expect(cache.put).toHaveBeenCalled();
  });

  it("does not cache responses with Set-Cookie or no-store", async () => {
    const { fetchHandler, fetchMock, cache } = loadServiceWorker();
    fetchMock.mockResolvedValue({
      ok: true,
      type: "basic",
      clone: () => ({ copy: true }),
      headers: {
        get: (k: string) => (k === "Cache-Control" ? "no-store" : null),
      },
    });
    const respondWith = dispatch(fetchHandler, `${origin}/_next/static/chunks/app.js`);
    await respondWith.mock.calls[0][0];
    await Promise.resolve();
    expect(cache.put).not.toHaveBeenCalled();
  });
});
