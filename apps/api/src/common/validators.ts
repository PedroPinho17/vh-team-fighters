import { ValidateBy, type ValidationOptions } from "class-validator";
import {
  INVALID_NIF_MESSAGE,
  INVALID_PHONE_MESSAGE,
  isValidPhone,
  isValidPtNif,
} from "@vh/shared";
import { isMediaKey } from "../media/media-folders";

/** Max length for any stored URL / path. */
export const URL_MAX_LENGTH = 2048;
/** Postgres INTEGER upper bound (amountCents, order). */
export const PG_INT_MAX = 2_147_483_647;

const RELATIVE_BASE = "https://relative.invalid";
// Whitespace, control characters and backslashes are never valid in a stored link
// (also stops tricks like "java\tscript:", "\u0000" or "/\\evil.example").
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARS = /[\s\u0000-\u001f\u007f\\]/;

export type SafeUrlOptions = {
  /** Also accept same-site paths starting with "/" (never "//"). */
  allowRelative?: boolean;
  /**
   * Also accept storage keys returned by /api/admin/media/presign
   * ("sponsors/<uuid>.png"), rendered by the web via mediaUrl().
   */
  allowMediaKey?: boolean;
};

/**
 * Accept only absolute http(s) URLs with a host, or (optionally) same-site paths
 * and media storage keys. Rejects javascript:, data:, vbscript:, mailto:,
 * protocol-relative "//host", backslashes, whitespace/control characters and
 * anything malformed.
 */
export function isSafeUrl(value: unknown, options: SafeUrlOptions = {}): boolean {
  if (typeof value !== "string" || value.length === 0 || value.length > URL_MAX_LENGTH) {
    return false;
  }
  if (UNSAFE_CHARS.test(value)) return false;
  if (options.allowMediaKey && isMediaKey(value)) return true;

  if (value.startsWith("/")) {
    if (!options.allowRelative || value.startsWith("//")) return false;
    try {
      return new URL(value, RELATIVE_BASE).origin === RELATIVE_BASE;
    } catch {
      return false;
    }
  }

  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && url.hostname.length > 0;
  } catch {
    return false;
  }
}

/** class-validator decorator for {@link isSafeUrl}. */
export function IsSafeUrl(options: SafeUrlOptions = {}, validationOptions?: ValidationOptions) {
  return ValidateBy(
    {
      name: "isSafeUrl",
      constraints: [options],
      validator: {
        validate: (value: unknown) => isSafeUrl(value, options),
        defaultMessage: () =>
          options.allowMediaKey
            ? "$property tem de ser uma imagem carregada no backoffice ou um URL http(s)."
            : options.allowRelative
              ? "$property tem de ser um URL http(s) ou um caminho do site começado por /."
              : "$property tem de ser um URL http(s) válido.",
      },
    },
    validationOptions,
  );
}

/** Optional Portuguese NIF (blank allowed; non-empty must pass check digit). */
export function IsOptionalPtNif(validationOptions?: ValidationOptions) {
  return ValidateBy(
    {
      name: "isOptionalPtNif",
      validator: {
        validate: (value: unknown) =>
          value == null || value === "" || (typeof value === "string" && isValidPtNif(value)),
        defaultMessage: () => INVALID_NIF_MESSAGE,
      },
    },
    validationOptions,
  );
}

/** Optional phone (blank allowed; PT national or international E.164). */
export function IsOptionalPhone(validationOptions?: ValidationOptions) {
  return ValidateBy(
    {
      name: "isOptionalPhone",
      validator: {
        validate: (value: unknown) =>
          value == null || value === "" || (typeof value === "string" && isValidPhone(value)),
        defaultMessage: () => INVALID_PHONE_MESSAGE,
      },
    },
    validationOptions,
  );
}
