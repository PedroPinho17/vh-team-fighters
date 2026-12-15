import {
  LOCALE_COOKIE,
  appendPublicLang,
  parseLocale,
  readLocaleFromCookieHeader,
  type PublicLocale,
} from "@/lib/locale";
import {
  PUBLIC_SAFETY_REVALIDATE_SECONDS,
  publicTagsForPath,
  type SiteTag,
} from "@/lib/cache-tags";

/**
 * Locale of the current request. Server: the `vh_locale` cookie read with next/headers
 * (imported lazily, so client bundles that share this module never load it). Browser:
 * document.cookie. Anything unreadable falls back to Portuguese.
 */
export async function requestLocale(): Promise<PublicLocale> {
  if (typeof window !== "undefined") return readLocaleFromCookieHeader(document.cookie);
  try {
    const { cookies } = await import("next/headers");
    const jar = await cookies();
    return parseLocale(jar.get(LOCALE_COOKIE)?.value);
  } catch {
    // Outside a request scope (build, sitemap, scripts): default language.
    return "pt";
  }
}

/** Browser: same-origin (Next rewrite). Server: hit Nest directly. */
export function getApiBase() {
  if (typeof window === "undefined") {
    return process.env.INTERNAL_API_URL ?? "http://127.0.0.1:3001";
  }
  return "";
}

export type PublicGetOptions = {
  /** Override the tags derived from the path (see publicTagsForPath). */
  tags?: SiteTag[];
  /**
   * Server only: reject after this many ms (default PUBLIC_FETCH_TIMEOUT_MS); 0 = wait for the
   * API. Pass 0 where a failure means «not found» (a detail page would answer 404 for a real
   * post just because the API was slow).
   */
  timeoutMs?: number;
};

/** Header the API sets when DeepL failed and part of the payload is still Portuguese. */
export const TRANSLATION_STATUS_HEADER = "x-vh-translation";
export const TRANSLATION_FALLBACK = "fallback";

type FetchOptions = RequestInit & {
  next?: { revalidate?: number | false; tags?: string[] };
};

export async function apiFetch<T>(path: string, options: FetchOptions = {}): Promise<T> {
  const res = await fetch(`${getApiBase()}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
    credentials: "include",
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `API error ${res.status}`);
  }
  return res.json() as Promise<T>;
}

/** Fetch init for a public GET on the server: Data Cache, locale-independent tags. */
export function publicCacheInit(path: string, opts: PublicGetOptions = {}): FetchOptions {
  return {
    cache: "force-cache",
    next: {
      tags: opts.tags ?? publicTagsForPath(path),
      revalidate: PUBLIC_SAFETY_REVALIDATE_SECONDS,
    },
  };
}

/**
 * Public GET in the visitor's language (`?lang=` from the vh_locale cookie).
 *
 * Server: cached in the Next Data Cache under the tags of its area, so an admin save
 * (revalidateSite) publishes it in every language at once. Browser (admin panel): never
 * cached — `force-cache` in a browser would reuse any stale HTTP entry.
 */
export async function publicGet<T>(path: string, opts: PublicGetOptions = {}): Promise<T> {
  const url = appendPublicLang(path, await requestLocale());
  if (typeof window !== "undefined") {
    return apiFetch<T>(url, { cache: "no-store" });
  }
  const request = (async () => {
    const res = await rawFetch(url, publicCacheInit(path, opts));
    // DeepL was down when this entry was cached: never serve that Portuguese copy as the
    // translation. Ask again (uncached) until the entry is revalidated.
    if (res.headers?.get?.(TRANSLATION_STATUS_HEADER) === TRANSLATION_FALLBACK) {
      return readJson<T>(await rawFetch(url, { cache: "no-store" }));
    }
    return readJson<T>(res);
  })();
  const timeoutMs = opts.timeoutMs ?? PUBLIC_FETCH_TIMEOUT_MS;
  return timeoutMs > 0 ? withTimeout(request, timeoutMs, path) : request;
}

/**
 * Longest a public page waits for one API call on the server. Past it the call rejects, and
 * every caller already falls back (empty list, default copy) as it does when the API is down:
 * a slow or cold API delays that part of the page, never the whole page.
 */
export const PUBLIC_FETCH_TIMEOUT_MS = 8_000;

/**
 * Rejects when `promise` takes longer than `ms`. A timer race, not an AbortSignal: a signal
 * turns off Next's per-request fetch dedupe, and the layout and the page share requests.
 * The fetch itself goes on, so a late answer still fills the Data Cache for the next visit.
 */
export function withTimeout<T>(promise: Promise<T>, ms: number, label = "request"): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`API timeout after ${ms} ms: ${label}`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function rawFetch(path: string, options: FetchOptions): Promise<Response> {
  return fetch(`${getApiBase()}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
  });
}

async function readJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `API error ${res.status}`);
  }
  return res.json() as Promise<T>;
}
