import { FORMAT_BCP47, formatCentsInput, resolveAppLang } from "./format";

/** Postgres INTEGER upper bound (amountCents, order). */
export const PG_INT_MAX = 2_147_483_647;

/** Same rule as the API (UpsertModalityDto.slug). */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** "Muay Thai — Avançado" → "muay-thai-avancado". */
export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100)
    .replace(/-+$/g, "");
}

export type ParseResult<T> = { ok: true; value: T } | { ok: false };

/**
 * Parse a non-negative whole number for "order"-style fields.
 * Empty → 0. Decimals, negatives and non-numbers → invalid.
 */
export function parseNonNegativeInt(input: string): ParseResult<number> {
  const trimmed = input.trim();
  if (trimmed === "") return { ok: true, value: 0 };
  if (!/^\d+$/.test(trimmed)) return { ok: false };
  const value = Number(trimmed);
  return value <= PG_INT_MAX ? { ok: true, value } : { ok: false };
}

/**
 * Parse a euro amount typed by a person in Portugal into integer cents.
 * Accepts "250", "250,5", "250,00", "1.234,56", "1234.56", "1 234,56", "€ 12,30".
 * Empty → null (clears the amount). Negative, more than 2 decimals or anything
 * malformed → invalid (never silently null).
 */
export function parseEurosToCents(input: string): ParseResult<number | null> {
  let s = input.replace(/€/g, "").replace(/\s+/g, "").trim();
  if (s === "") return { ok: true, value: null };
  if (!/^[\d.,]+$/.test(s)) return { ok: false };

  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma !== -1 && lastDot !== -1) {
    // Both present: the last one is the decimal separator, the other groups thousands.
    const decimal = lastComma > lastDot ? "," : ".";
    const group = decimal === "," ? "." : ",";
    s = s.split(group).join("").replace(decimal, ".");
  } else if (lastComma !== -1) {
    if (s.indexOf(",") !== lastComma) return { ok: false }; // "1,234,56"
    s = s.replace(",", ".");
  } else if (lastDot !== -1 && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.split(".").join(""); // "1.234" / "1.234.567" = thousands (pt-PT)
  }

  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!match) return { ok: false };
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents <= PG_INT_MAX ? { ok: true, value: cents } : { ok: false };
}

/**
 * 123456 → form input string with the active locale decimal separator
 * (`1234,56` pt / `1234.56` en). Accepts optional app lang (`pt`/`en`/`es`/`fr`).
 */
export function formatCentsAsEuros(
  cents: number | null | undefined,
  lang?: string | null,
): string {
  if (cents == null) return "";
  return formatCentsInput(cents, { locale: FORMAT_BCP47[resolveAppLang(lang)] });
}

/**
 * "@vhteam" / "vhteam" / "instagram.com/vhteam" → "https://www.instagram.com/vhteam".
 * http(s) URLs are kept; empty → null; anything else is returned for the API to reject.
 */
export function normalizeInstagram(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return s;
  const fromHost = /^(?:www\.)?instagram\.com\/([A-Za-z0-9._]{1,30})\/?$/i.exec(s);
  if (fromHost) return `https://www.instagram.com/${fromHost[1]}`;
  const handle = /^@?([A-Za-z0-9._]{1,30})$/.exec(s);
  if (handle) return `https://www.instagram.com/${handle[1]}`;
  return s;
}

/**
 * "+351 912 345 678" / "351912345678" → "https://wa.me/351912345678".
 * http(s) URLs (wa.me, api.whatsapp.com) are kept; empty → null.
 */
export function normalizeWhatsapp(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return s;
  const digits = s.replace(/[\s().+-]/g, "");
  if (/^\d{8,15}$/.test(digits)) return `https://wa.me/${digits}`;
  return s;
}

function mapApiValidationMessage(message: string): string {
  const m = message.trim();
  if (/uuid is expected/i.test(m) || /must be a UUID/i.test(m)) return "Identificador inválido.";
  if (/must be an integer/i.test(m)) return "Indique um número inteiro.";
  if (/must be a boolean/i.test(m)) return "Indique sim ou não.";
  if (/should not be empty/i.test(m)) return "Campo obrigatório.";
  return m;
}

const STATUS_MESSAGES: Record<number, string> = {
  400: "Dados inválidos.",
  401: "Sessão expirada. Inicia sessão novamente.",
  403: "Sem permissão para esta ação.",
  404: "Não encontrado.",
  409: "Já existe um registo com estes dados.",
  413: "Pedido demasiado grande.",
  429: "Demasiados pedidos. Tenta mais tarde.",
};

/**
 * Human pt-PT message from an API error response body (Nest's
 * { message: string | string[] } or plain text).
 */
export function apiErrorMessage(status: number, bodyText: string): string {
  let message: unknown;
  try {
    message = (JSON.parse(bodyText) as { message?: unknown })?.message;
  } catch {
    message = undefined;
  }
  if (Array.isArray(message)) {
    const parts = message
      .filter((m): m is string => typeof m === "string" && m.trim() !== "")
      .map((m) => mapApiValidationMessage(m));
    if (parts.length) return parts.join(" ");
  }
  if (typeof message === "string" && message.trim() !== "") {
    return mapApiValidationMessage(message);
  }
  if (STATUS_MESSAGES[status]) return STATUS_MESSAGES[status];
  return status >= 500 ? "Erro no servidor. Tenta novamente." : `Erro (${status}).`;
}
