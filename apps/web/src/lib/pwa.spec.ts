import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";
import manifest from "../app/manifest";

const publicDir = path.resolve(__dirname, "../../public");

describe("web app manifest", () => {
  const m = manifest();

  it("has the club identity and dark theme", () => {
    expect(m).toMatchObject({
      name: "VH Team Fighters",
      short_name: "VH Team",
      lang: "pt-PT",
      display: "standalone",
      background_color: "#0d0f12",
      theme_color: "#0d0f12",
      start_url: "/",
    });
  });

  it("lists 192 and 512 PNG icons that exist in public/", () => {
    const sizes = (m.icons ?? []).map((i) => i.sizes);
    expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    for (const icon of m.icons ?? []) {
      expect(icon.type).toBe("image/png");
      expect(existsSync(path.join(publicDir, icon.src))).toBe(true);
    }
    expect(existsSync(path.join(publicDir, "icons/apple-touch-icon.png"))).toBe(true);
  });
});

type FetchHandler = (event: {
  request: { url: string; method: string; mode: string };
  respondWith: (r: Promise<unknown>) => void;
}) => void;

/** Run public/sw.js in a sandbox and return its fetch listener plus the fakes. */
function loadServiceWorker() {
  const listeners: Record<string, FetchHandler> = {};
  const cache = { addAll: vi.fn(async () => undefined), put: vi.fn(async () => undefined) };
  const offline = { offline: true };
  const caches = {
    open: vi.fn(async () => cache),
    match: vi.fn(async (req: unknown) => (req === "/offline" ? offline : undefined)),
    keys: vi.fn(async () => []),
    delete: vi.fn(async () => true),
  };
  const fetchMock = vi.fn();
  const self = {
    location: { origin: "https://vh.example" },
    addEventListener: (type: string, fn: FetchHandler) => {
      listeners[type] = fn;
    },
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn() },
  };
  const source = readFileSync(path.join(publicDir, "sw.js"), "utf8");
  vm.runInNewContext(source, { self, caches, fetch: fetchMock, URL, Response, Promise });
  return { fetchHandler: listeners.fetch, caches, cache, fetchMock, offline };
}

function dispatch(handler: FetchHandler, url: string, opts: { method?: string; mode?: string } = {}) {
  const respondWith = vi.fn();
  handler({
    request: { url, method: opts.method ?? "GET", mode: opts.mode ?? "no-cors" },
    respondWith,
  });
  return respondWith;
}

describe("service worker (public/sw.js)", () => {
  it.each([
    "https://vh.example/api/public/plans",
    "https://vh.example/api/admin/members",
    "https://vh.example/api/auth/get-session",
    "https://vh.example/admin",
    "https://vh.example/admin/pagamentos",
  ])("never intercepts %s (network only, nothing cached)", (url) => {
    const { fetchHandler, caches } = loadServiceWorker();
    expect(dispatch(fetchHandler, url, { mode: "navigate" })).not.toHaveBeenCalled();
    expect(dispatch(fetchHandler, url)).not.toHaveBeenCalled();
    expect(caches.match).not.toHaveBeenCalled();
  });

  it("ignores non-GET requests and other origins", () => {
    const { fetchHandler } = loadServiceWorker();
    expect(dispatch(fetchHandler, "https://vh.example/contactos", { method: "POST" })).not.toHaveBeenCalled();
    expect(dispatch(fetchHandler, "https://cdn.example/_next/static/a.js")).not.toHaveBeenCalled();
  });

  it("navigations go to the network and fall back to /offline when it fails", async () => {
    const { fetchHandler, fetchMock, offline, cache } = loadServiceWorker();
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const respondWith = dispatch(fetchHandler, "https://vh.example/horarios", { mode: "navigate" });
    expect(respondWith).toHaveBeenCalledTimes(1);
    await expect(respondWith.mock.calls[0][0]).resolves.toBe(offline);
    // Pages are never stored.
    expect(cache.put).not.toHaveBeenCalled();
  });

  it("caches only hashed build assets", async () => {
    const { fetchHandler, fetchMock, cache } = loadServiceWorker();
    const response = { ok: true, type: "basic", clone: () => ({ copy: true }) };
    fetchMock.mockResolvedValue(response);
    const respondWith = dispatch(fetchHandler, "https://vh.example/_next/static/chunks/app.js");
    await expect(respondWith.mock.calls[0][0]).resolves.toBe(response);
    await Promise.resolve();
    expect(cache.put).toHaveBeenCalledTimes(1);

    expect(dispatch(fetchHandler, "https://vh.example/logo.png")).not.toHaveBeenCalled();
  });
});
