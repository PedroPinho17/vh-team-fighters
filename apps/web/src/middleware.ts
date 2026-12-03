import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_COOKIE_CANDIDATES = [
  "better-auth.session_token",
  "__Secure-better-auth.session_token",
  "__Host-better-auth.session_token",
];

function hasSessionCookie(request: NextRequest): boolean {
  return SESSION_COOKIE_CANDIDATES.some((name) => Boolean(request.cookies.get(name)?.value));
}

/**
 * Protect /admin/* (except login) with a session cookie presence check.
 * Full role/session validation still runs in the panel layout + API guards.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (!pathname.startsWith("/admin")) {
    return NextResponse.next();
  }
  if (pathname === "/admin/login" || pathname.startsWith("/admin/login/")) {
    return NextResponse.next();
  }
  if (!hasSessionCookie(request)) {
    const login = new URL("/admin/login", request.url);
    // Honoured by the login form only via safeAdminNext (same-origin /admin paths).
    login.searchParams.set("next", pathname + request.nextUrl.search);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"],
};
