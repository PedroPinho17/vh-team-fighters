import * as nodemailer from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";
import { getBrandConfig } from "@vh/shared";

/** Resolved SMTP used by every sender (DB when enabled+complete, else env). */
export type EffectiveSmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  pass?: string;
  fromName: string;
  fromAddress: string;
  /** True when effective host is empty / localhost / Mailpit-like. */
  isDevLike: boolean;
  source: "db" | "env";
};

export const SMTP_DEV_LIKE_PRODUCTION =
  "O servidor de email efectivo aponta para um ambiente de desenvolvimento. Em produção o envio está bloqueado.";

const CACHE_TTL_MS = 30_000;

type Loader = () => Promise<EffectiveSmtpConfig>;

let loader: Loader | null = null;
let cache: { at: number; value: EffectiveSmtpConfig } | null = null;

export function registerMailConfigLoader(fn: Loader | null) {
  loader = fn;
  cache = null;
}

export function invalidateMailConfigCache() {
  cache = null;
}

export function smtpSecureFlag(port: number, secureEnv?: string | null): boolean {
  const raw = secureEnv?.trim().toLowerCase();
  if (raw === "true" || raw === "1") return true;
  if (raw === "false" || raw === "0") return false;
  return port === 465;
}

/** Hosts / ports that must not send real mail when NODE_ENV=production. */
export function isDevLikeSmtp(host: string, port: number): boolean {
  const h = host.trim().toLowerCase();
  if (!h) return true;
  if (h === "localhost" || h === "127.0.0.1" || h === "::1") return true;
  if (h.includes("mailpit")) return true;
  if (port === 1025 && (h === "localhost" || h === "127.0.0.1" || h === "::1")) return true;
  return false;
}

export function parseSmtpFrom(raw: string): { fromName: string; fromAddress: string } {
  const trimmed = raw.trim();
  const match = /^(.+?)\s*<([^>]+)>$/.exec(trimmed);
  if (match) {
    return { fromName: match[1]!.trim().replace(/^"|"$/g, ""), fromAddress: match[2]!.trim() };
  }
  return { fromName: "", fromAddress: trimmed };
}

export function formatMailFrom(fromName: string, fromAddress: string): string {
  const address = fromAddress.trim();
  const name = fromName.trim().replace(/[\r\n]+/g, " ");
  if (!name) return address;
  return `${name} <${address}>`;
}

/** Nodemailer `to` / `replyTo`: named address when a clean display name is known. */
export type MailRecipient = string | { name: string; address: string };

const MAIL_RECIPIENT_NAME_MAX = 100;

/**
 * Build a nodemailer recipient. Never alters `address`. Strips CR/LF, quotes,
 * angle brackets and commas from the display name (header-injection risks),
 * caps length, and falls back to the plain address when the name is empty.
 */
export function mailRecipient(address: string, name?: string | null): MailRecipient {
  if (name == null) return address;
  const cleaned = name
    .replace(/[\r\n]+/g, " ")
    .replace(/[<>"'`,]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAIL_RECIPIENT_NAME_MAX)
    .trim();
  if (!cleaned) return address;
  return { name: cleaned, address };
}

/** Build config purely from SMTP_* env (sync fallback). */
export function envSmtpConfig(): EffectiveSmtpConfig {
  const port = Number(process.env.SMTP_PORT ?? 587);
  const host = (process.env.SMTP_HOST ?? "127.0.0.1").trim();
  const fromRaw = process.env.SMTP_FROM?.trim() || getBrandConfig().emailFromDefault;
  const { fromName, fromAddress } = parseSmtpFrom(fromRaw);
  const user = process.env.SMTP_USER?.trim() || undefined;
  return {
    host,
    port: Number.isFinite(port) && port > 0 ? port : 587,
    secure: smtpSecureFlag(port, process.env.SMTP_SECURE),
    user,
    pass: user ? process.env.SMTP_PASS : undefined,
    fromName,
    fromAddress,
    isDevLike: isDevLikeSmtp(host, Number.isFinite(port) ? port : 587),
    source: "env",
  };
}

export async function getEffectiveSmtpConfig(): Promise<EffectiveSmtpConfig> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.value;
  const value = loader ? await loader() : envSmtpConfig();
  cache = { at: Date.now(), value };
  return value;
}

/**
 * True when mail can be sent — replaces SMTP_HOST gates.
 * DB source: host present. Env source: SMTP_HOST must be set explicitly
 * (transport still defaults to 127.0.0.1 when building options from empty env).
 */
export async function isSmtpConfigured(): Promise<boolean> {
  const config = await getEffectiveSmtpConfig();
  if (config.source === "db") return Boolean(config.host.trim());
  return Boolean(process.env.SMTP_HOST?.trim());
}

export function assertProductionSmtpAllowed(config: EffectiveSmtpConfig): void {
  if (process.env.NODE_ENV === "production" && config.isDevLike) {
    throw new Error(SMTP_DEV_LIKE_PRODUCTION);
  }
}

function toTransportOptions(config: EffectiveSmtpConfig): SMTPTransport.Options {
  return {
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.user ? { user: config.user, pass: config.pass ?? "" } : undefined,
  };
}

/** SMTP transport from the shared resolver (DB or env). Shared by every email job. */
export async function createMailTransport() {
  const config = await getEffectiveSmtpConfig();
  assertProductionSmtpAllowed(config);
  return nodemailer.createTransport(toTransportOptions(config));
}

/**
 * Transport for Super Admin «email de teste» with optional unsaved override.
 * Still blocked when production + unsafe effective host (override or resolved).
 */
export async function createMailTransportFromConfig(config: EffectiveSmtpConfig) {
  assertProductionSmtpAllowed(config);
  return nodemailer.createTransport(toTransportOptions(config));
}

export async function mailFrom(): Promise<string> {
  const config = await getEffectiveSmtpConfig();
  return formatMailFrom(config.fromName, config.fromAddress);
}
