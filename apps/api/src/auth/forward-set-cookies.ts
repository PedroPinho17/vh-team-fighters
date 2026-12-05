import type { Response } from "express";

/**
 * Append every Set-Cookie from a Better Auth `returnHeaders: true` result onto the Nest
 * response. Uses append (not set) so other cookies are preserved.
 */
export function forwardSetCookies(
  res: Response,
  headers: Headers | { getSetCookie?: () => string[]; get: (name: string) => string | null } | null | undefined,
): void {
  if (!headers) return;

  let cookies: string[] = [];
  if (typeof headers.getSetCookie === "function") {
    cookies = headers.getSetCookie();
  } else {
    const single = headers.get("set-cookie");
    if (single) cookies = [single];
  }

  for (const cookie of cookies) {
    if (cookie) res.append("Set-Cookie", cookie);
  }
}
