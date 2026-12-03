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
    return process.env.INTERNAL_API_URL ?? "http://localhost:3001";
  }
  return "";
}

type FetchOptions = RequestInit & { next?: { revalidate?: number } };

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

export async function publicGet<T>(path: string, revalidate = 60): Promise<T> {
  const lang = await requestLocale();
  return apiFetch<T>(appendPublicLang(path, lang), { next: { revalidate } });
}
