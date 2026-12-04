import { getApiBase } from "@/lib/api";
import { isBackofficeRole, normalizeRole, type AppRole } from "@/lib/roles";

export type BackofficeCheck =
  | { ok: true; role: AppRole }
  | { ok: false; reason: "unauthenticated" | "forbidden" };

type SessionPayload = {
  user?: { role?: unknown; mustChangePassword?: unknown } | null;
} | null;

/**
 * Validates the caller's Better Auth session against the API (never trusts the mere
 * presence of a cookie) and requires a backoffice role: SUPER_ADMIN, ADMIN or EDITOR.
 * Accounts that must still change their password are refused, like AdminGuard does.
 */
export async function checkBackofficeSession(
  cookieHeader: string | null | undefined,
): Promise<BackofficeCheck> {
  if (!cookieHeader?.trim()) return { ok: false, reason: "unauthenticated" };
  let payload: SessionPayload = null;
  try {
    const res = await fetch(`${getApiBase()}/api/auth/get-session`, {
      method: "GET",
      headers: { cookie: cookieHeader, accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return { ok: false, reason: "unauthenticated" };
    payload = (await res.json()) as SessionPayload;
  } catch {
    return { ok: false, reason: "unauthenticated" };
  }
  const user = payload?.user;
  if (!user) return { ok: false, reason: "unauthenticated" };
  if (!isBackofficeRole(user.role) || user.mustChangePassword === true) {
    return { ok: false, reason: "forbidden" };
  }
  return { ok: true, role: normalizeRole(user.role) };
}
