import { TWO_FACTOR_EMAIL_CODE_MINUTES, getBrandConfig } from "@vh/shared";

/** Config estático do Better Auth — testável sem DataSource / Pool. */
export const authEmailPassword = {
  enabled: true,
  disableSignUp: true,
  minPasswordLength: 12,
  /** Token de reposição (segundos). Better Auth default is 3600. */
  resetPasswordTokenExpiresIn: 3600,
  /** Revoga as outras sessões quando a palavra-passe é reposta pelo link. */
  revokeSessionsOnPasswordReset: true,
} as const;

/** Rate limits for password reset endpoints (window seconds / max requests). */
export const authPasswordResetRateLimit = {
  requestWindow: 300,
  requestMax: 5,
  resetWindow: 60,
  resetMax: 5,
} as const;

/**
 * Sign-in limit Better Auth applies by default to `/sign-in/*` (3 requests per 10 s per IP).
 * The passkey sign-in (`/passkey/verify-authentication`) is not under `/sign-in`, so without
 * its own rule it would get the general 100 per minute.
 */
export const authSignInRateLimit = { window: 10, max: 3 } as const;

/** Better Auth `rateLimit.customRules` (per IP and path; window in seconds). */
export const authRateLimitRules = {
  "/request-password-reset": {
    window: authPasswordResetRateLimit.requestWindow,
    max: authPasswordResetRateLimit.requestMax,
  },
  "/passkey/verify-authentication": authSignInRateLimit,
  // Second factor: few tries per minute (the plugin also locks the account after repeated failures).
  "/two-factor/verify-totp": { window: 60, max: 5 },
  "/two-factor/verify-backup-code": { window: 60, max: 5 },
  // Email code: few sends per minute (each one is an email) and few tries.
  "/two-factor/send-otp": { window: 60, max: 3 },
  "/two-factor/verify-otp": { window: 60, max: 5 },
  "/two-factor/enable": { window: 60, max: 5 },
  "/two-factor/generate-backup-codes": { window: 60, max: 5 },
  "/two-factor/disable": { window: 60, max: 5 },
  "/reset-password": {
    window: authPasswordResetRateLimit.resetWindow,
    max: authPasswordResetRateLimit.resetMax,
  },
} as const;

/** Per-email cap, independent of the IP bucket (same generic response when exceeded). */
export const authPasswordResetEmailThrottle = {
  max: 3,
  windowSeconds: 15 * 60,
} as const;

/**
 * Header stamped by mountAuthIpMiddleware after Express resolves req.ip.
 * Better Auth must NOT read X-Forwarded-For (see docs/GO_LIVE.md / 10-seguranca.md).
 */
export const authIpAddressHeaders = ["x-vh-client-ip"] as const;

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

/**
 * Better Auth `twoFactor` plugin: 6-digit TOTP every 30 s, 10 single-use backup codes and,
 * as an alternative, a 6-digit code by email (OTP). The email code is valid for `period`
 * minutes, stored hashed, single use, and dropped after `allowedAttempts` wrong tries.
 * Any account with the second factor on may ask for it (the plugin keeps no per-user choice);
 * with no TOTP set up, verifying an email code also turns the second factor on.
 */
export const authTwoFactorOptions = {
  issuer: getBrandConfig().clubName,
  totpOptions: { digits: 6, period: 30 },
  backupCodeOptions: { amount: 10, length: 10 },
  otpOptions: { digits: 6, period: TWO_FACTOR_EMAIL_CODE_MINUTES, storeOTP: "hashed", allowedAttempts: 5 },
} as const;
