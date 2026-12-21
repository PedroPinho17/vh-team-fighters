import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "dotenv";

/**
 * Environment of the E2E stack.
 *
 * The infrastructure is the development docker-compose.yml (postgres, redis, garage,
 * mailpit). Its credentials come from the root .env, read here without touching
 * process.env and never printed. Everything the app needs is then set explicitly, so
 * the E2E run never uses the development database or Redis:
 *   - database `vh_e2e` (created by the global setup) on the compose Postgres;
 *   - Redis logical database 5 (flushed at the start of every run);
 *   - web on 127.0.0.1:3000 and API on 127.0.0.1:3001, both built and started in
 *     production mode.
 *
 * The values below that look like secrets exist only for these tests.
 */

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

function rootEnv(): Record<string, string> {
  const file = resolve(ROOT, ".env");
  return existsSync(file) ? parse(readFileSync(file)) : {};
}

const infra = rootEnv();

function pick(key: string, fallback: string): string {
  const value = process.env[key] ?? infra[key];
  return value && value.trim() ? value.trim() : fallback;
}

export const WEB_PORT = 3000;
export const API_PORT = 3001;
export const WEB_URL = `http://127.0.0.1:${WEB_PORT}`;
export const API_URL = `http://127.0.0.1:${API_PORT}`;
export const MAILPIT_URL = pick("E2E_MAILPIT_URL", "http://127.0.0.1:8025");

const pgUser = pick("POSTGRES_USER", "vh");
const pgPassword = pick("POSTGRES_PASSWORD", "vhsecret");
const pgHost = pick("E2E_POSTGRES_HOST", "127.0.0.1:5435");

export const E2E_DATABASE = "vh_e2e";
/** Maintenance connection (to create the E2E database). */
export const POSTGRES_ADMIN_URL = `postgresql://${encodeURIComponent(pgUser)}:${encodeURIComponent(pgPassword)}@${pgHost}/postgres`;
export const DATABASE_URL = `postgresql://${encodeURIComponent(pgUser)}:${encodeURIComponent(pgPassword)}@${pgHost}/${E2E_DATABASE}`;
export const REDIS_URL = pick("E2E_REDIS_URL", "redis://127.0.0.1:6382/5");

/** Test-only Better Auth secret: it encrypts the known TOTP secret of the test admin. */
export const BETTER_AUTH_SECRET = "e2e-only-better-auth-secret-not-used-anywhere-else";

/** Test admin created by the global setup (SUPER_ADMIN, 2FA on, no forced password change). */
export const ADMIN = {
  email: "e2e.admin@vhteamfighters.pt",
  password: "E2e-Admin-Pass-2026!",
  name: "Admin E2E",
} as const;

/** Saved session of the test admin (written by tests/auth.setup.ts). */
export const ADMIN_STATE = "playwright/.auth/admin.json";

export const ENROLLMENT_NOTIFY_TO = "inscricoes.e2e@vhteamfighters.pt";

/**
 * The API refuses the .env.example S3 keys in production mode. When the local .env still
 * has them, the E2E run uses test-only keys instead: no flow uploads files, so Garage is
 * only needed by the CI stack (which has random keys, like the compose smoke test).
 */
const EXAMPLE_S3_ACCESS = "GKabcdef0123456789abcdef01234567";
function s3Keys(): { access: string; secret: string } {
  const access = pick("S3_ACCESS_KEY", "");
  const secret = pick("S3_SECRET_KEY", "");
  if (!access || access === EXAMPLE_S3_ACCESS || secret === "0123456789abcdef".repeat(4)) {
    return { access: "GKe2e000000000000000000000000000", secret: "e2e0".repeat(16) };
  }
  return { access, secret };
}

/** Environment of the API, the web and the database scripts. */
export function appEnv(): Record<string, string> {
  return {
    NODE_ENV: "production",
    TZ: "UTC",
    DATABASE_URL,
    REDIS_URL,
    REDIS_PASSWORD: "",
    BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: WEB_URL,
    NEXT_PUBLIC_APP_URL: WEB_URL,
    NEXT_PUBLIC_API_URL: WEB_URL,
    INTERNAL_API_URL: API_URL,
    PORT: String(API_PORT),
    TRUST_PROXY_HOPS: "1",
    WEBAUTHN_RP_ID: "localhost",
    // Plain HTTP on the local stack (cookies without Secure, http media URLs).
    ALLOW_INSECURE_S3: "true",
    S3_ENDPOINT: pick("S3_ENDPOINT", "http://127.0.0.1:3900"),
    S3_PUBLIC_URL: pick("S3_PUBLIC_URL", "http://vh-media.web.garage.localhost:3902"),
    NEXT_PUBLIC_S3_PUBLIC_URL: pick("NEXT_PUBLIC_S3_PUBLIC_URL", "http://vh-media.web.garage.localhost:3902"),
    S3_REGION: pick("S3_REGION", "garage"),
    S3_ACCESS_KEY: s3Keys().access,
    S3_SECRET_KEY: s3Keys().secret,
    S3_BUCKET: pick("S3_BUCKET", "vh-media"),
    NEXT_PUBLIC_S3_BUCKET: pick("S3_BUCKET", "vh-media"),
    S3_PRIVATE_BUCKET: pick("S3_PRIVATE_BUCKET", "vh-private"),
    S3_FORCE_PATH_STYLE: "true",
    S3_CORS_ORIGINS: WEB_URL,
    GARAGE_ADMIN_URL: pick("GARAGE_ADMIN_URL", "http://127.0.0.1:3903"),
    GARAGE_ADMIN_TOKEN: pick("GARAGE_ADMIN_TOKEN", ""),
    GARAGE_RPC_SECRET: "",
    HEALTH_CHECK_S3: "false",
    // Every email goes to Mailpit. In production mode the API refuses SMTP on "localhost" /
    // "127.0.0.1" (a guard against shipping a site that mails into Mailpit); the E2E run
    // wants exactly that, so it uses the same loopback address written as IPv6.
    SMTP_HOST: "::ffff:127.0.0.1",
    SMTP_PORT: "1025",
    SMTP_SECURE: "false",
    SMTP_USER: "",
    SMTP_PASS: "",
    SMTP_FROM: "noreply@vhteamfighters.pt",
    ENROLLMENT_NOTIFY_TO,
    // No outside services: no DeepL, no LLM, no Sentry.
    DEEPL_API_KEY: "",
    LLM_API_KEY: "",
    SENTRY_DSN: "",
    NEXT_PUBLIC_SENTRY_DSN: "",
    SETTINGS_ENCRYPTION_KEY: "",
    CSP_ENFORCE: "false",
    // Seed admin (the global setup turns it into the test admin).
    ADMIN_EMAIL: ADMIN.email,
    ADMIN_PASSWORD: ADMIN.password,
    ADMIN_NAME: ADMIN.name,
    // `next start` serves the regular build (standalone needs symlinks on Windows).
    NEXT_STANDALONE: "false",
    NEXT_TELEMETRY_DISABLED: "1",
  };
}
