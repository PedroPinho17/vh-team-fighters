import type { SessionAuthMethod } from "@vh/shared";

/** Sign-in paths that only prove the password (the twoFactor plugin may stop them halfway). */
const PASSWORD_SIGN_IN_PATHS = new Set(["/sign-in/email", "/sign-in/username"]);

const KNOWN_METHODS = new Set<string>(["password", "second-factor", "passkey"]);

type HookCtx = {
  path?: string;
  context?: { session?: { session?: { authMethod?: unknown } | null } | null };
} | null;

/**
 * How a new session was opened, from the Better Auth endpoint that creates it:
 * - `/passkey/…` (WebAuthn sign-in) → passkey;
 * - `/two-factor/…` (TOTP or backup code verified) → second-factor;
 * - a password sign-in → password.
 * Any other path (for example `/change-password` replacing the session) keeps the method
 * of the session it replaces; with nothing to inherit it is `password`, the weakest.
 */
export function sessionAuthMethodFor(
  session: { authMethod?: unknown },
  ctx: HookCtx,
): SessionAuthMethod {
  const path = ctx?.path ?? "";
  if (path.startsWith("/passkey/")) return "passkey";
  if (path.startsWith("/two-factor/")) return "second-factor";
  if (PASSWORD_SIGN_IN_PATHS.has(path)) return "password";
  for (const inherited of [session.authMethod, ctx?.context?.session?.session?.authMethod]) {
    if (typeof inherited === "string" && KNOWN_METHODS.has(inherited)) return inherited as SessionAuthMethod;
  }
  return "password";
}

/** Better Auth `databaseHooks.session.create.before`: stamp `authMethod` on the new session. */
export async function stampSessionAuthMethod<T extends object>(
  session: T,
  ctx: unknown,
): Promise<{ data: T & { authMethod: SessionAuthMethod } }> {
  return { data: { ...session, authMethod: sessionAuthMethodFor(session as { authMethod?: unknown }, ctx as HookCtx) } };
}
