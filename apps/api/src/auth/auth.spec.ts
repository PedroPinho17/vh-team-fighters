import { describe, expect, it } from "vitest";
import {
  authCookieAttributes,
  authEmailPassword,
  authIpAddressHeaders,
  authPasswordResetEmailThrottle,
  authPasswordResetRateLimit,
  authRateLimitRules,
  authSignInRateLimit,
  authUserDefaults,
} from "./auth.config";

describe("auth hardening (runtime config)", () => {
  it("disables public email/password sign-up", () => {
    expect(authEmailPassword.disableSignUp).toBe(true);
    expect(authEmailPassword.enabled).toBe(true);
  });

  it("defaults new users to NONE (no backoffice)", () => {
    expect(authUserDefaults.roleDefault).toBe("NONE");
  });

  it("requires min password length of 12", () => {
    expect(authEmailPassword.minPasswordLength).toBe(12);
  });

  it("configures password reset token expiry and rate limits", () => {
    expect(authEmailPassword.resetPasswordTokenExpiresIn).toBe(3600);
    expect(authEmailPassword.revokeSessionsOnPasswordReset).toBe(true);
    expect(authPasswordResetRateLimit.requestMax).toBeLessThanOrEqual(5);
    expect(authPasswordResetRateLimit.requestWindow).toBeGreaterThanOrEqual(60);
    expect(authPasswordResetEmailThrottle).toEqual({ max: 3, windowSeconds: 15 * 60 });
    expect(authIpAddressHeaders).toEqual(["x-vh-client-ip"]);
  });

  it("passkey sign-in has the same limit as the password sign-in (3 per 10 s)", () => {
    expect(authSignInRateLimit).toEqual({ window: 10, max: 3 });
    expect(authRateLimitRules["/passkey/verify-authentication"]).toEqual(authSignInRateLimit);
  });

  it("second factor and password reset keep their own limits", () => {
    for (const path of [
      "/two-factor/verify-totp",
      "/two-factor/verify-backup-code",
      "/two-factor/enable",
      "/two-factor/generate-backup-codes",
      "/two-factor/disable",
    ] as const) {
      expect(authRateLimitRules[path]).toEqual({ window: 60, max: 5 });
    }
    expect(authRateLimitRules["/request-password-reset"]).toEqual({ window: 300, max: 5 });
    expect(authRateLimitRules["/reset-password"]).toEqual({ window: 60, max: 5 });
  });

  it("authIpAddressHeaders equals the stamped client-IP header only", () => {
    expect([...authIpAddressHeaders]).toEqual(["x-vh-client-ip"]);
  });
});

describe("authCookieAttributes", () => {
  it("production over HTTPS: httpOnly, SameSite=Lax and Secure", () => {
    expect(authCookieAttributes({ NODE_ENV: "production", authUrl: "https://vh.pt" })).toEqual({
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      path: "/",
    });
  });

  it("the CI smoke flag never disables Secure on an HTTPS site", () => {
    expect(
      authCookieAttributes({
        NODE_ENV: "production",
        ALLOW_INSECURE_S3: "true",
        authUrl: "https://vh.pt",
      }).secure,
    ).toBe(true);
  });

  it("CI smoke (production build on plain HTTP) keeps httpOnly but drops Secure", () => {
    const attrs = authCookieAttributes({
      NODE_ENV: "production",
      ALLOW_INSECURE_S3: "true",
      authUrl: "http://localhost:3000",
    });
    expect(attrs.secure).toBe(false);
    expect(attrs.httpOnly).toBe(true);
  });

  it("development: not Secure (http://localhost), still httpOnly + Lax", () => {
    const attrs = authCookieAttributes({ NODE_ENV: "development", authUrl: "http://localhost:3000" });
    expect(attrs).toMatchObject({ httpOnly: true, sameSite: "lax", secure: false });
  });
});
