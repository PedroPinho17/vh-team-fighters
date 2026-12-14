import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { ADMIN_MANIFEST_PATH, adminManifest } from "./pwa/manifest";
import { classifySwRequest } from "./pwa/sw-routes";

const publicDir = path.resolve(__dirname, "../../public");
const origin = "https://vh.example";

const appDir = path.resolve(__dirname, "../app");

describe("web app manifest", () => {
  const m = adminManifest();

  it("has the club identity, lang, start_url and dark theme", () => {
    expect(m).toMatchObject({
      name: "VH Team Fighters",
      short_name: "VHTF",
      lang: "pt-PT",
      display: "standalone",
      background_color: "#0d0f12",
      theme_color: "#0d0f12",
      start_url: "/admin",
      scope: "/admin",
    });
    // start_url must sit inside the scope or the browser drops the scope.
    expect(m.start_url?.startsWith(m.scope ?? "")).toBe(true);
  });

  it("is linked only from the /admin layout, never from the public site", () => {
    expect(existsSync(path.join(appDir, "manifest.ts"))).toBe(false);
    const root = readFileSync(path.join(appDir, "layout.tsx"), "utf8");
    expect(root).not.toMatch(/manifest:/);
    expect(root).not.toMatch(/PwaInstallLoader|BEFORE_INSTALL_CAPTURE_SCRIPT|appleWebApp/);
    const admin = readFileSync(path.join(appDir, "admin/layout.tsx"), "utf8");
    expect(admin).toMatch(/manifest: ADMIN_MANIFEST_PATH/);
    expect(admin).toMatch(/BEFORE_INSTALL_CAPTURE_SCRIPT/);
    expect(ADMIN_MANIFEST_PATH).toBe("/admin/manifest.webmanifest");
    expect(existsSync(path.join(appDir, "admin/manifest.webmanifest/route.ts"))).toBe(true);
  });

  it("offers no «Instalar aplicação» on public pages", () => {
    for (const file of ["components/site-header.tsx", "components/site-footer.tsx"]) {
      const src = readFileSync(path.resolve(__dirname, "..", file), "utf8");
      expect(src).not.toMatch(/Instalar aplica|requestPwaInstall|useInstallCtaVisible|InstallAppButton/);
    }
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

  it("theme and background colours come from the --ink design token", () => {
    const css = readFileSync(path.resolve(__dirname, "../app/globals.css"), "utf8");
    const ink = /--ink:\s*(#[0-9a-fA-F]{6})/.exec(css)?.[1]?.toLowerCase();
    expect(ink).toBe(m.theme_color);
    expect(m.background_color).toBe(m.theme_color);
  });

  it("keeps the icons small", () => {
    for (const icon of m.icons ?? []) {
      expect(statSync(path.join(publicDir, icon.src)).size).toBeLessThan(40 * 1024);
    }
  });

  it("exposes backoffice shortcuts", () => {
    const urls = (m.shortcuts ?? []).map((s) => s.url);
    expect(urls).toEqual(["/admin/pagamentos", "/admin/atletas"]);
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
    clients: {
      claim: vi.fn(),
      matchAll: vi.fn(async (): Promise<unknown[]> => []),
      openWindow: vi.fn(async () => null),
    },
    registration: { showNotification: vi.fn(async () => undefined) },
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
  return { fetchHandler: listeners.fetch, caches, cache, fetchMock, offline, listeners, self };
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

describe("service worker lifecycle and push (public/sw.js)", () => {
  type AnyHandler = (event: Record<string, unknown>) => void;
  const fire = (listeners: Record<string, unknown>, type: string, event: Record<string, unknown>) =>
    (listeners[type] as AnyHandler)(event);

  it("precaches /offline on install but waits for «Atualizar» before taking over", async () => {
    const { listeners, cache, self } = loadServiceWorker();
    const waits: Promise<unknown>[] = [];
    fire(listeners, "install", { waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
    expect(cache.addAll).toHaveBeenCalledWith(expect.arrayContaining(["/offline", "/icons/icon-192.png"]));
    expect(self.skipWaiting).not.toHaveBeenCalled();
    fire(listeners, "message", { data: { type: "SKIP_WAITING" } });
    expect(self.skipWaiting).toHaveBeenCalledTimes(1);
  });

  it("drops older vh-* caches on activate and keeps the current ones", async () => {
    const { listeners, caches } = loadServiceWorker();
    caches.keys.mockResolvedValue(["vh-offline-v2", "vh-static-v2", "vh-offline-v3", "vh-static-v3", "other-app"]);
    const waits: Promise<unknown>[] = [];
    fire(listeners, "activate", { waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
    const deleted = caches.delete.mock.calls.map((c: unknown[]) => c[0]);
    expect(deleted.sort()).toEqual(["vh-offline-v2", "vh-static-v2"]);
  });

  it("never caches /media (athlete photos)", async () => {
    const { fetchHandler, cache } = loadServiceWorker();
    expect(dispatch(fetchHandler, `${origin}/media/members/ana.jpg`)).not.toHaveBeenCalled();
    expect(cache.put).not.toHaveBeenCalled();
  });

  it("shows a push with the club icon and only opens same-origin paths", async () => {
    const { listeners, self } = loadServiceWorker();
    const waits: Promise<unknown>[] = [];
    const payload = { title: "Pagamento em falta", body: "Olá Ana", url: "https://evil.example/x", tag: "t1" };
    fire(listeners, "push", { data: { json: () => payload, text: () => "" }, waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
    expect(self.registration.showNotification).toHaveBeenCalledWith("Pagamento em falta", {
      body: "Olá Ana",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      lang: "pt-PT",
      tag: "t1",
      data: { url: "/admin" },
    });
  });

  it("shows a visitor push in its language; an odd lang falls back to pt-PT", async () => {
    const { listeners, self } = loadServiceWorker();
    const waits: Promise<unknown>[] = [];
    const send = (payload: Record<string, unknown>) =>
      fire(listeners, "push", { data: { json: () => payload, text: () => "" }, waitUntil: (p: Promise<unknown>) => waits.push(p) });
    send({ title: "Nouvel événement: Gala", url: "/eventos/e1", lang: "fr-FR" });
    send({ title: "x", url: "/eventos/e1", lang: "<script>" });
    await Promise.all(waits);
    const calls = self.registration.showNotification.mock.calls as unknown as Array<[string, { lang: string; data: unknown }]>;
    expect(calls[0][1]).toMatchObject({ lang: "fr-FR", data: { url: "/eventos/e1" } });
    expect(calls[1][1].lang).toBe("pt-PT");
  });

  it("falls back to the club name and plain text when the payload is not JSON", async () => {
    const { listeners, self } = loadServiceWorker();
    const waits: Promise<unknown>[] = [];
    fire(listeners, "push", {
      data: { json: () => { throw new SyntaxError("x"); }, text: () => "Olá" },
      waitUntil: (p: Promise<unknown>) => waits.push(p),
    });
    await Promise.all(waits);
    expect(self.registration.showNotification).toHaveBeenCalledWith(
      "VH Team Fighters",
      expect.objectContaining({ body: "Olá", data: { url: "/admin" } }),
    );
  });

  it("a click focuses an open app window and goes to the path, or opens a new one", async () => {
    const { listeners, self } = loadServiceWorker();
    const close = vi.fn();
    const client = { url: `${origin}/admin`, focus: vi.fn(async () => client), navigate: vi.fn(async () => client) };
    self.clients.matchAll.mockResolvedValue([client]);
    let waits: Promise<unknown>[] = [];
    fire(listeners, "notificationclick", {
      notification: { close, data: { url: "/admin/perfil" } },
      waitUntil: (p: Promise<unknown>) => waits.push(p),
    });
    await Promise.all(waits);
    expect(close).toHaveBeenCalled();
    expect(client.focus).toHaveBeenCalled();
    expect(client.navigate).toHaveBeenCalledWith("/admin/perfil");
    expect(self.clients.openWindow).not.toHaveBeenCalled();

    self.clients.matchAll.mockResolvedValue([]);
    waits = [];
    fire(listeners, "notificationclick", {
      notification: { close, data: { url: "//evil.example" } },
      waitUntil: (p: Promise<unknown>) => waits.push(p),
    });
    await Promise.all(waits);
    expect(self.clients.openWindow).toHaveBeenCalledWith("/admin");
  });
});

