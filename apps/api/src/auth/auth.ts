import { Logger } from "@nestjs/common";
import { betterAuth } from "better-auth";
import { passkey } from "@better-auth/passkey";
import { twoFactor } from "better-auth/plugins";
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { Pool } from "pg";
import { poolSizeFromEnv, resolveDatabaseUrl } from "@vh/database";
import { resolveAuthSecret } from "../env";
import {
  authCookieAttributes,
  authEmailPassword,
  authIpAddressHeaders,
  authPasswordResetRateLimit,
  authTwoFactorOptions,
  authUserDefaults,
} from "./auth.config";
import { guardPasskeyDelete } from "./passkey-delete-guard";
import {
  consumePasswordResetEmailAttempt,
  PASSWORD_RESET_GENERIC,
} from "./password-reset-throttle";
import { rejectDeactivatedSession } from "./reject-deactivated-session";
import { stampSessionAuthMethod } from "./session-auth-method";
import { assertTwoFactorMayBeDisabled } from "./two-factor-disable-guard";
import { sendResetPasswordEmail } from "./send-reset-password-email";

const logger = new Logger("Auth");

export { authEmailPassword, authUserDefaults } from "./auth.config";
export { DEACTIVATED_ACCOUNT_MESSAGE, rejectDeactivatedSession } from "./reject-deactivated-session";

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const authUrl = process.env.BETTER_AUTH_URL ?? appUrl;
const rpID = process.env.WEBAUTHN_RP_ID ?? "localhost";
const isProd = process.env.NODE_ENV === "production";

/** Local hosts browsers treat as different origins (localhost ≠ 127.0.0.1). */
const localOrigins = [
  appUrl,
  authUrl,
  "http://localhost:3000",
  "http://localhost:3001",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:3001",
  "http://[::1]:3000",
  "http://[::1]:3001",
];

const trustedOrigins = isProd
  ? [...new Set([appUrl, authUrl].filter(Boolean))]
  : [...new Set(localOrigins.filter(Boolean))];

const globalForPool = globalThis as unknown as { authPgPool?: Pool };

/**
 * Native pg pool for Better Auth (sessions, passkeys, mustChangePassword).
 * Separate from the TypeORM pool, so its size is capped independently
 * (AUTH_DATABASE_POOL_MAX, default 5).
 */
export const authPool =
  globalForPool.authPgPool ??
  new Pool({
    connectionString: resolveDatabaseUrl(),
    max: poolSizeFromEnv("AUTH_DATABASE_POOL_MAX", 5),
  });

if (process.env.NODE_ENV !== "production") {
  globalForPool.authPgPool = authPool;
}

/** Close the Better Auth pool once; safe to call more than once. */
export async function closeAuthPool(pool: Pool = authPool): Promise<void> {
  if (pool.ended || pool.ending) return;
  await pool.end();
  if (globalForPool.authPgPool === pool) {
    delete globalForPool.authPgPool;
  }
}

/**
 * Better Auth — registo público desactivado (contas só via seed / processo interno).
 * Papel por omissão: NONE (sem acesso ao backoffice).
 */
/** Session lifetime: 12 h since last use; renewed at most once per hour. */
export const SESSION_EXPIRES_IN_SECONDS = 12 * 60 * 60;
export const SESSION_UPDATE_AGE_SECONDS = 60 * 60;

export const auth = betterAuth({
  database: authPool,
  secret: resolveAuthSecret(),
  baseURL: authUrl,
  basePath: "/api/auth",
  trustedOrigins,
  emailAndPassword: {
    ...authEmailPassword,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: ({ user, url }) => {
      // Do not await: SMTP latency must not reveal whether the account exists.
      void sendResetPasswordEmail({ to: user.email, name: user.name ?? "", url }).catch((error) => {
        logger.error(
          `Falha ao enviar o email de reposição: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
      return Promise.resolve();
    },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      "/request-password-reset": {
        window: authPasswordResetRateLimit.requestWindow,
        max: authPasswordResetRateLimit.requestMax,
      },
      // Second factor: few tries per minute (the plugin also locks the account after repeated failures).
      "/two-factor/verify-totp": { window: 60, max: 5 },
      "/two-factor/verify-backup-code": { window: 60, max: 5 },
      "/two-factor/enable": { window: 60, max: 5 },
      "/two-factor/generate-backup-codes": { window: 60, max: 5 },
      "/two-factor/disable": { window: 60, max: 5 },
      "/reset-password": {
        window: authPasswordResetRateLimit.resetWindow,
        max: authPasswordResetRateLimit.resetMax,
      },
    },
  },
  advanced: {
    // httpOnly + SameSite=Lax + Secure in production (see authCookieAttributes).
    defaultCookieAttributes: authCookieAttributes({ ...process.env, authUrl }),
    // Stamped by mountAuthIpMiddleware from Express req.ip; never trust a client value.
    ipAddress: {
      ipAddressHeaders: [...authIpAddressHeaders],
    },
  },
  // One session config for everyone: 12 h without use ends the session, use renews it
  // (at most once per hour), so active staff and members are not interrupted.
  session: {
    expiresIn: SESSION_EXPIRES_IN_SECONDS,
    updateAge: SESSION_UPDATE_AGE_SECONDS,
    additionalFields: {
      authMethod: { type: "string", required: false, input: false },
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: authUserDefaults.roleDefault,
        input: false,
      },
      mustChangePassword: {
        type: "boolean",
        required: false,
        defaultValue: false,
        input: false,
      },
      active: {
        type: "boolean",
        required: false,
        defaultValue: true,
        input: false,
      },
    },
  },
  databaseHooks: {
    session: {
      create: {
        before: async (session, ctx) => {
          const { data } = await rejectDeactivatedSession(session, ctx);
          return stampSessionAuthMethod(data, ctx);
        },
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/request-password-reset") {
        const email = typeof ctx.body?.email === "string" ? ctx.body.email : "";
        const allowed = await consumePasswordResetEmailAttempt(email);
        if (!allowed) return PASSWORD_RESET_GENERIC;
      }
      // Better Auth's own delete-passkey skips the Nest last-method rule — enforce it here too.
      if (ctx.path === "/two-factor/disable") {
        const current = await getSessionFromCtx(ctx).catch(() => null);
        assertTwoFactorMayBeDisabled((current?.user as { role?: string } | undefined)?.role);
        return;
      }
      if (ctx.path !== "/passkey/delete-passkey") return;
      const session = await getSessionFromCtx(ctx).catch(() => null);
      await guardPasskeyDelete({
        path: ctx.path,
        userId: session?.user?.id,
        pool: authPool,
      });
    }),
  },
  plugins: [
    // TOTP + backup codes. Required for SUPER_ADMIN / ADMIN / PRESIDENT by AdminGuard
    // (a passkey sign-in counts as the second factor).
    twoFactor(authTwoFactorOptions),
    passkey({
      rpID,
      rpName: "VH Team Fighters",
      origin: appUrl,
    }),
  ],
});

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  /** Storage key (e.g. avatars/<uuid>.jpg) or null — rendered via mediaUrl on the web. */
  image?: string | null;
  role?: string;
  mustChangePassword?: boolean;
  /** true once a TOTP code was verified (Better Auth twoFactor plugin). */
  twoFactorEnabled?: boolean;
  /** false = account deactivated by a Super Admin (AuthGuard / AdminGuard). */
  active?: boolean;
};
