import { MemberStatus } from "@vh/database";

/** Lower-case, trimmed email, or null. */
export function normalizeEmailKey(email: string | null | undefined): string | null {
  const value = email?.trim().toLowerCase();
  return value ? value : null;
}

/**
 * Digits of a phone number, comparable across formats: spaces, dashes and «+» are dropped,
 * and a Portuguese number keeps its last 9 digits (so «+351 912 345 678», «00351912345678»
 * and «912345678» are the same number). Fewer than 6 digits is not a usable key.
 */
export function normalizePhoneKey(phone: string | null | undefined): string | null {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 12 && digits.startsWith("351")) digits = digits.slice(3);
  return digits.length >= 6 ? digits : null;
}

export type DuplicateMatch = {
  id: string;
  fullName: string;
  status: MemberStatus;
  isAthlete: boolean;
  isMember: boolean;
  matchedBy: Array<"email" | "phone">;
};

export const DUPLICATE_MEMBER_CODE = "DUPLICATE_MEMBER";

/** pt-PT message of the 409 for the first match. */
export function duplicateMessage(matches: DuplicateMatch[]): string {
  const first = matches[0];
  const who = first && !first.isAthlete && first.isMember ? "um sócio" : "um atleta";
  const by = new Set(matches.flatMap((m) => m.matchedBy));
  const what =
    by.has("email") && by.has("phone") ? "email/telefone" : by.has("email") ? "email" : "telefone";
  return `Já existe ${who} com este ${what}.`;
}

/**
 * SQL (Postgres) that normalises a phone column the same way as `normalizePhoneKey` for the
 * comparison: digits only, without a leading 00 / 351 country prefix.
 */
export const PHONE_KEY_SQL = (column: string) =>
  `regexp_replace(regexp_replace(regexp_replace(${column}, '\\D', '', 'g'), '^00', ''), '^351(\\d{9})$', '\\1')`;
