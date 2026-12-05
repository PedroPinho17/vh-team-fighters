/** Config estático do Better Auth — testável sem DataSource / Pool. */
export const authEmailPassword = {
  enabled: true,
  disableSignUp: true,
  minPasswordLength: 12,
  /** Token de reposição (segundos). Better Auth default is 3600. */
  resetPasswordTokenExpiresIn: 3600,
} as const;

/** Rate limits for password reset endpoints (window seconds / max requests). */
export const authPasswordResetRateLimit = {
  requestWindow: 300,
  requestMax: 5,
  resetWindow: 60,
  resetMax: 5,
} as const;

export const authUserDefaults = {
  roleDefault: "NONE",
} as const;

/**
 * Session cookie attributes. Always httpOnly + SameSite=Lax; Secure in production.
 * The only exception is the CI smoke stack (production build served over plain HTTP,
 * flagged with ALLOW_INSECURE_S3=true): it applies only when the auth URL itself is
 * http://, so an HTTPS deployment never gets non-Secure cookies, whatever the flags.
 */
export function authCookieAttributes(env: {
  NODE_ENV?: string;
  ALLOW_INSECURE_S3?: string;
  authUrl: string;
}): { httpOnly: true; sameSite: "lax"; secure: boolean; path: "/" } {
  const isProd = env.NODE_ENV === "production";
  const plainHttpSmoke = env.ALLOW_INSECURE_S3 === "true" && env.authUrl.startsWith("http://");
  return { httpOnly: true, sameSite: "lax", secure: isProd && !plainHttpSmoke, path: "/" };
}
