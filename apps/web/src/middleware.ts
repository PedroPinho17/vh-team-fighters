import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  detectLocaleFromAcceptLanguage,
  isAdminPath,
  isCrawlerUserAgent,
  isPublicLocale,
  LANG_QUERY,
  LOCALE_COOKIE,
  LOCALE_MAX_AGE,
  PATHNAME_HEADER,
  withLocaleCookie,
  type PublicLocale,
} from "@/lib/locale";
import { ADMIN_MANIFEST_PATH } from "@/lib/pwa/manifest";
import {
  buildContentSecurityPolicy,
  createNonce,
  CSP_NONCE_HEADER,
  cspHeaderName,
  type CspEnv,
} from "@/lib/csp";

/**
 * Read per request (Node.js runtime), so CSP_ENFORCE and the origins change with a restart.
 * NEXT_PUBLIC_* are spelled out so the build inlines them.
 */
function cspEnv(): CspEnv {
  return {
    NODE_ENV: process.env.NODE_ENV,
    CSP_ENFORCE: process.env.CSP_ENFORCE,
    CSP_IMG_SRC: process.env.CSP_IMG_SRC,
    CSP_CONNECT_SRC: process.env.CSP_CONNECT_SRC,
    NEXT_PUBLIC_S3_PUBLIC_URL: process.env.NEXT_PUBLIC_S3_PUBLIC_URL,
    S3_PUBLIC_URL: process.env.S3_PUBLIC_URL,
    S3_ENDPOINT: process.env.S3_ENDPOINT,
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  };
}

const SESSION_COOKIE_CANDIDATES = [
  "better-auth.session_token",
  "__Secure-better-auth.session_token",
  "__Host-better-auth.session_token",
];

function hasSessionCookie(request: NextRequest): boolean {
  return SESSION_COOKIE_CANDIDATES.some((name) => Boolean(request.cookies.get(name)?.value));
}

/**
 * Public pages: `?lang=xx` picks the language for this request and is remembered
 * in vh_locale. Without it, a valid vh_locale (the visitor's own choice) is kept; on a first
 * visit the browser's Accept-Language picks it (crawlers stay on Portuguese) and is remembered
 * the same way, already applied to this first render. The pathname is forwarded so the root layout can set `<html lang>`
 * and hreflang alternates.
 * /admin/* (except login): session cookie presence check. Full role/session
 * validation still runs in the panel layout + API guards.
 * Every page gets a fresh CSP nonce: on the request (Next.js reads it from there to tag its
 * own scripts, and the layouts read `x-nonce`) and on the response.
 */
export function middleware(request: NextRequest) {
  const env = cspEnv();
  const nonce = createNonce();
  const policy = buildContentSecurityPolicy(nonce, env);
  const headerName = cspHeaderName(env);
  const headers = new Headers(request.headers);
  headers.set(CSP_NONCE_HEADER, nonce);
  headers.set(headerName, policy);
  const response = route(request, headers);
  response.headers.set(headerName, policy);
  return response;
}

function route(request: NextRequest, headers: Headers) {
  const { pathname } = request.nextUrl;
  headers.set(PATHNAME_HEADER, pathname);

  if (isAdminPath(pathname)) {
    // Public auth pages (no session required). change-password still needs a session.
    // The web app manifest is static (no personal data) and browsers fetch it without cookies.
    const isPublicAuth =
      pathname === ADMIN_MANIFEST_PATH ||
      pathname === "/admin/login" ||
      pathname.startsWith("/admin/login/") ||
      pathname === "/admin/forgot-password" ||
      pathname.startsWith("/admin/forgot-password/") ||
      pathname === "/admin/reset-password" ||
      pathname.startsWith("/admin/reset-password/");
    if (!isPublicAuth && !hasSessionCookie(request)) {
      const login = new URL("/admin/login", request.url);
      // Honoured by the login form only via safeAdminNext (same-origin /admin paths).
      login.searchParams.set("next", pathname + request.nextUrl.search);
      return NextResponse.redirect(login);
    }
    return NextResponse.next({ request: { headers } });
  }

  const lang = request.nextUrl.searchParams.get(LANG_QUERY);
  if (isPublicLocale(lang)) return withLocale(request, headers, lang);

  // Without ?lang the page language depends on the cookie or, on a first visit, on
  // Accept-Language: caches must not hand one visitor's language to another.
  if (isPublicLocale(request.cookies.get(LOCALE_COOKIE)?.value)) {
    return varyOnLanguage(NextResponse.next({ request: { headers } }));
  }
  if (isCrawlerUserAgent(request.headers.get("user-agent"))) {
    return varyOnLanguage(NextResponse.next({ request: { headers } }));
  }
  const detected = detectLocaleFromAcceptLanguage(request.headers.get("accept-language"));
  return varyOnLanguage(withLocale(request, headers, detected));
}

/** Applies the language to this render (request cookie) and remembers it (response cookie). */
function withLocale(request: NextRequest, headers: Headers, locale: PublicLocale) {
  headers.set("cookie", withLocaleCookie(request.headers.get("cookie"), locale));
  const response = NextResponse.next({ request: { headers } });
  if (request.cookies.get(LOCALE_COOKIE)?.value !== locale) {
    response.cookies.set(LOCALE_COOKIE, locale, {
      path: "/",
      maxAge: LOCALE_MAX_AGE,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
  }
  return response;
}

function varyOnLanguage(response: NextResponse) {
  response.headers.append("Vary", "Accept-Language");
  response.headers.append("Vary", "Cookie");
  return response;
}

export const config = {
  // Pages only: no API proxy, Next internals or files with an extension.
  matcher: ["/((?!api/|_next/|.*\.[\w]+$).*)"],
  runtime: "nodejs",
};
