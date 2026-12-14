/*
 * VH Team Fighters service worker (hand-written, no dependencies).
 * Classification mirrors apps/web/src/lib/pwa/sw-routes.ts (keep in sync; covered by tests).
 *
 * - cache-first: hashed build assets (/_next/static), /icons/ and fonts;
 * - stale-while-revalidate: other same-origin images of the public site;
 * - network-only, never cached: /api (auth included), /admin, auth pages and /media
 *   (athlete photos and other uploads) — no personal data is ever stored here;
 * - navigations go to the network and fall back to the precached /offline page.
 *
 * Updates: a new worker waits until the page asks it to take over («Nova versão
 * disponível — Atualizar»); CACHE_VERSION bump drops every older vh-* cache on activate.
 */
const CACHE_VERSION = 3;
const OFFLINE_CACHE = `vh-offline-v${CACHE_VERSION}`;
const STATIC_CACHE = `vh-static-v${CACHE_VERSION}`;
const OFFLINE_URL = "/offline";
const PRECACHE = [
  OFFLINE_URL,
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];
const SWR_MAX_ENTRIES = 60;
const DEFAULT_NOTIFICATION_URL = "/admin";

function isSensitivePath(pathname) {
  if (pathname === "/api" || pathname.startsWith("/api/")) return true;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return true;
  if (pathname === "/media" || pathname.startsWith("/media/")) return true;
  const authExact = new Set([
    "/entrar",
    "/registo",
    "/registar",
    "/login",
    "/forgot-password",
    "/reset-password",
    "/change-password",
  ]);
  if (authExact.has(pathname)) return true;
  if (
    pathname.startsWith("/entrar/") ||
    pathname.startsWith("/registo/") ||
    pathname.startsWith("/registar/")
  ) {
    return true;
  }
  return false;
}

function isNextStaticAsset(pathname) {
  return pathname.startsWith("/_next/static/");
}

function isIconOrFont(pathname) {
  if (pathname.startsWith("/icons/")) return true;
  return /\.(?:woff2?|ttf|otf)$/i.test(pathname);
}

function isSameOriginImage(pathname) {
  return /\.(?:png|jpe?g|gif|webp|avif|svg|ico)$/i.test(pathname);
}

function classify(method, url, origin, mode) {
  const m = String(method || "GET").toUpperCase();
  if (m !== "GET" && m !== "HEAD") return "bypass";
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return "bypass";
  }
  if (parsed.origin !== origin) return "bypass";
  const pathname = parsed.pathname;
  const isNavigate = mode === "navigate";
  if (isSensitivePath(pathname)) return isNavigate ? "network-only-nav" : "bypass";
  if (isNavigate) return "network-first-nav";
  if (isNextStaticAsset(pathname) || isIconOrFont(pathname)) return "cache-first";
  if (isSameOriginImage(pathname)) return "stale-while-revalidate";
  return "bypass";
}

function isCacheableResponse(response) {
  if (!response || !response.ok || response.type !== "basic") return false;
  if (response.headers.get("Set-Cookie")) return false;
  const cc = (response.headers.get("Cache-Control") || "").toLowerCase();
  if (cc.includes("no-store") || cc.includes("private")) return false;
  return true;
}

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  const overflow = keys.length - maxEntries;
  for (let i = 0; i < overflow; i += 1) {
    await cache.delete(keys[i]);
  }
}

async function networkFirstNavigation(request) {
  try {
    return await fetch(request);
  } catch {
    const offline = await caches.match(OFFLINE_URL);
    return offline || Response.error();
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (isCacheableResponse(response)) {
    const copy = response.clone();
    const cache = await caches.open(STATIC_CACHE);
    await cache.put(request, copy);
  }
  return response;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  const networkPromise = fetch(request)
    .then(async (response) => {
      if (isCacheableResponse(response)) {
        await cache.put(request, response.clone());
        await trimCache(STATIC_CACHE, SWR_MAX_ENTRIES);
      }
      return response;
    })
    .catch(() => undefined);
  if (cached) {
    void networkPromise;
    return cached;
  }
  const fresh = await networkPromise;
  return fresh || Response.error();
}

/** Only same-origin paths open from a notification (never an URL from the payload host). */
function notificationUrl(value) {
  if (typeof value === "string" && value.startsWith("/") && !value.startsWith("//")) return value;
  return DEFAULT_NOTIFICATION_URL;
}

self.addEventListener("install", (event) => {
  // No skipWaiting here: an update waits for «Atualizar» (message SKIP_WAITING below).
  event.waitUntil(caches.open(OFFLINE_CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("vh-") && key !== OFFLINE_CACHE && key !== STATIC_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const strategy = classify(request.method, request.url, self.location.origin, request.mode);
  if (strategy === "bypass") return;

  if (strategy === "network-only-nav" || strategy === "network-first-nav") {
    // Never put HTML (especially admin/auth) into a cache; only fall back to /offline.
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  if (strategy === "cache-first") {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (strategy === "stale-while-revalidate") {
    event.respondWith(staleWhileRevalidate(request));
  }
});

// «Notificações no dispositivo» (Web Push). The payload is shown, never stored.
self.addEventListener("push", (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json() || {};
    } catch {
      data = { body: event.data.text() };
    }
  }
  const title = typeof data.title === "string" && data.title ? data.title : "VH Team Fighters";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof data.body === "string" ? data.body : "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      lang: typeof data.lang === "string" && /^[a-z]{2}(-[A-Z]{2})?$/.test(data.lang) ? data.lang : "pt-PT",
      tag: typeof data.tag === "string" && data.tag ? data.tag : undefined,
      data: { url: notificationUrl(data.url) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = notificationUrl(event.notification.data && event.notification.data.url);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        let sameOrigin = false;
        try {
          sameOrigin = new URL(client.url).origin === self.location.origin;
        } catch {
          sameOrigin = false;
        }
        if (sameOrigin && "focus" in client) {
          return client.focus().then((focused) => {
            const target = focused || client;
            return typeof target.navigate === "function" ? target.navigate(url).catch(() => target) : target;
          });
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
