import { betterAuth } from "better-auth";
import { passkey } from "@better-auth/passkey";
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { Pool } from "pg";
import { poolSizeFromEnv, resolveDatabaseUrl } from "@vh/database";
import { resolveAuthSecret } from "../env";
import {
  authCookieAttributes,
  authEmailPassword,
  authPasswordResetRateLimit,
  authUserDefaults,
} from "./auth.config";
import { guardPasskeyDelete } from "./passkey-delete-guard";
import { rejectDeactivatedSession } from "./reject-deactivated-session";
import { sendResetPasswordEmail } from "./send-reset-password-email";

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
export const auth = betterAuth({
  database: authPool,
  secret: resolveAuthSecret(),
  baseURL: authUrl,
  basePath: "/api/auth",
  trustedOrigins,
  emailAndPassword: {
    ...authEmailPassword,
    sendResetPassword: async ({ user, url }) => {
      await sendResetPasswordEmail({ to: user.email, name: user.name ?? "", url });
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
      "/reset-password": {
        window: authPasswordResetRateLimit.resetWindow,
        max: authPasswordResetRateLimit.resetMax,
      },
    },
  },
  advanced: {
    // httpOnly + SameSite=Lax + Secure in production (see authCookieAttributes).
    defaultCookieAttributes: authCookieAttributes({ ...process.env, authUrl }),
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
        before: rejectDeactivatedSession,
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      // Better Auth's own delete-passkey skips the Nest last-method rule — enforce it here too.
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
  /** false = account deactivated by a Super Admin (AuthGuard / AdminGuard). */
  active?: boolean;
};
