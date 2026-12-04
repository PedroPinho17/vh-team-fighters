import {
  LOCALE_COOKIE,
  appendPublicLang,
  parseLocale,
  readLocaleFromCookieHeader,
  type PublicLocale,
} from "@/lib/locale";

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
  /** Time-based revalidate in seconds. Prefer tags for CMS content that must publish immediately. */
  revalidate?: number | false;
  tags?: string[];
};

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

/**
 * Public GET with optional Data Cache tags / revalidate.
 * Pass a number for legacy TTL-only caching, or `{ tags }` for on-demand revalidation.
 */
export async function publicGet<T>(
  path: string,
  revalidateOrOpts: number | PublicGetOptions = 60,
): Promise<T> {
  const lang = await requestLocale();
  const opts: PublicGetOptions =
    typeof revalidateOrOpts === "number"
      ? { revalidate: revalidateOrOpts }
      : revalidateOrOpts;

  const next: { revalidate?: number | false; tags?: string[] } = {};
  if (opts.tags?.length) next.tags = opts.tags;
  // Only set revalidate when explicitly provided — omit so tag-only caches wait for revalidateTag.
  if (opts.revalidate !== undefined) next.revalidate = opts.revalidate;
  else if (!opts.tags?.length) next.revalidate = 60;

  return apiFetch<T>(appendPublicLang(path, lang), { next });
}
