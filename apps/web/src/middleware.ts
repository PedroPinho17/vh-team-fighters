import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  isAdminPath,
  isPublicLocale,
  LANG_QUERY,
  LOCALE_COOKIE,
  LOCALE_MAX_AGE,
  PATHNAME_HEADER,
  withLocaleCookie,
} from "@/lib/locale";
import { ADMIN_MANIFEST_PATH } from "@/lib/pwa/manifest";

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
 * in vh_locale; the pathname is forwarded so the root layout can set `<html lang>`
 * and hreflang alternates.
 * /admin/* (except login): session cookie presence check. Full role/session
 * validation still runs in the panel layout + API guards.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const headers = new Headers(request.headers);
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
  if (!isPublicLocale(lang)) return NextResponse.next({ request: { headers } });

  headers.set("cookie", withLocaleCookie(request.headers.get("cookie"), lang));
  const response = NextResponse.next({ request: { headers } });
  if (request.cookies.get(LOCALE_COOKIE)?.value !== lang) {
    response.cookies.set(LOCALE_COOKIE, lang, { path: "/", maxAge: LOCALE_MAX_AGE, sameSite: "lax" });
  }
  return response;
}

export const config = {
  // Pages only: no API proxy, Next internals or files with an extension.
  matcher: ["/((?!api/|_next/|.*\.[\w]+$).*)"],
};
