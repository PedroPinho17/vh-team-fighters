/**
 * Central brand (white-label) configuration.
 *
 * Every value comes from an optional `CLUB_*` environment variable and falls back to the
 * VH Team Fighters defaults, so a deployment without these variables behaves exactly as before.
 * Values are trimmed; empty strings and invalid colours / URLs fall back to the defaults.
 */
export interface BrandConfig {
  /** Full club name (e.g. «VH Team Fighters»). */
  clubName: string;
  /** Short name for tight spaces (e.g. «VH Team»). */
  shortName: string;
  /** Legal / association name (e.g. «Associação VH Team Fighters»). */
  associationName: string;
  /** Town or city of the club (e.g. «Lobão»). */
  location: string;
  /** Accent colour, strict `#rrggbb`. */
  accent: string;
  /** Darker accent colour, strict `#rrggbb`. */
  accentStrong: string;
  /** Sender address used when no SMTP sender is configured. */
  emailFromDefault: string;
  /** Example site URL for samples and previews, without a trailing slash. */
  siteUrlExample: string;
}

export const DEFAULT_BRAND_CONFIG: Readonly<BrandConfig> = Object.freeze({
  clubName: "VH Team Fighters",
  shortName: "VH Team",
  associationName: "Associação VH Team Fighters",
  location: "Lobão",
  accent: "#dc2626",
  accentStrong: "#b91c1c",
  emailFromDefault: "noreply@vhteamfighters.local",
  siteUrlExample: "https://vhteamfighters.pt",
});

const HEX6 = /^#[0-9a-fA-F]{6}$/;
const HTTP_URL = /^https?:\/\/[^\s/?#]+[^\s]*$/i;

type BrandEnv = Record<string, string | undefined>;

function text(env: BrandEnv, key: string): string | undefined {
  const value = env[key]?.trim();
  return value ? value : undefined;
}

function hexColor(env: BrandEnv, key: string, fallback: string): string {
  const value = text(env, key);
  return value && HEX6.test(value) ? value : fallback;
}

function siteUrl(env: BrandEnv, key: string, fallback: string): string {
  const value = text(env, key);
  if (!value || !HTTP_URL.test(value)) return fallback;
  const stripped = value.replace(/\/+$/, "");
  return HTTP_URL.test(stripped) ? stripped : fallback;
}

/** Resolves the brand from an env-like record (defaults to the current `process.env`). */
export function resolveBrandConfig(env: BrandEnv = currentEnv()): BrandConfig {
  const clubName = text(env, "CLUB_NAME") ?? DEFAULT_BRAND_CONFIG.clubName;
  const customName = clubName !== DEFAULT_BRAND_CONFIG.clubName;
  return {
    clubName,
    shortName: text(env, "CLUB_SHORT_NAME") ?? DEFAULT_BRAND_CONFIG.shortName,
    associationName:
      text(env, "CLUB_ASSOCIATION_NAME") ??
      (customName ? `Associação ${clubName}` : DEFAULT_BRAND_CONFIG.associationName),
    location: text(env, "CLUB_LOCATION") ?? DEFAULT_BRAND_CONFIG.location,
    accent: hexColor(env, "CLUB_ACCENT", DEFAULT_BRAND_CONFIG.accent),
    accentStrong: hexColor(env, "CLUB_ACCENT_STRONG", DEFAULT_BRAND_CONFIG.accentStrong),
    emailFromDefault: text(env, "CLUB_EMAIL_FROM_DEFAULT") ?? DEFAULT_BRAND_CONFIG.emailFromDefault,
    siteUrlExample: siteUrl(env, "CLUB_SITE_URL_EXAMPLE", DEFAULT_BRAND_CONFIG.siteUrlExample),
  };
}

/** Brand for the current process, read from `process.env` at call time. */
export function getBrandConfig(): BrandConfig {
  return resolveBrandConfig(currentEnv());
}

/**
 * `process.env` when it exists (Node), or an empty record (browser bundles). Read through
 * `globalThis` because this package is compiled without Node types.
 */
function currentEnv(): BrandEnv {
  const proc = (globalThis as { process?: { env?: BrandEnv } }).process;
  return proc?.env ?? {};
}
