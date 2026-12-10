/** Clear pt-PT message for an invalid phone number. */
export const INVALID_PHONE_MESSAGE =
  "Número de telefone inválido. Indica um número português (9 dígitos) ou com indicativo internacional (ex.: +351...).";

/** Strip spaces, dashes and parentheses (keep leading + / digits). */
export function stripPhoneDecoration(value: string | null | undefined): string {
  return String(value ?? "")
    .trim()
    .replace(/[\s\-()]/g, "");
}

type ParsedPhone = {
  /** Digits only, without a leading + / 00 country marker. */
  digits: string;
  /** True when the caller supplied + or 00. */
  international: boolean;
};

function parsePhone(value: string | null | undefined): ParsedPhone | null {
  const cleaned = stripPhoneDecoration(value);
  if (!cleaned) return { digits: "", international: false };

  let digits = cleaned;
  let international = false;
  if (digits.startsWith("+")) {
    digits = digits.slice(1);
    international = true;
  } else if (digits.startsWith("00")) {
    digits = digits.slice(2);
    international = true;
  }
  if (!/^\d+$/.test(digits)) return null;
  return { digits, international };
}

/** Portuguese national number: mobile 91/92/93/96 or landline starting with 2. */
export function isValidPtNationalDigits(nine: string): boolean {
  return /^(?:9[1236]\d{7}|2\d{8})$/.test(nine);
}

/**
 * Validate an optional phone field.
 * - Blank → valid
 * - PT (9 digits, or +351 / 00351) → 9 national digits (mobile or landline)
 * - Other international prefix → E.164 length 8–15 digits total
 */
export function isValidPhone(value: string | null | undefined): boolean {
  const parsed = parsePhone(value);
  if (!parsed) return false;
  if (!parsed.digits) return true;

  if (!parsed.international) {
    // National trunk "0…" without country code is ambiguous for storage/WhatsApp.
    if (parsed.digits.startsWith("0")) return false;
    if (parsed.digits.length === 9) return isValidPtNationalDigits(parsed.digits);
    // Looks like a mistyped PT mobile/landline (right prefix, wrong length).
    if (/^(?:9[1236]|2)/.test(parsed.digits)) return false;
    // Bare international without +/00: 10–15 digits (E.164 without +).
    return parsed.digits.length >= 10 && parsed.digits.length <= 15;
  }

  // Explicit international.
  if (parsed.digits.startsWith("351")) {
    const national = parsed.digits.slice(3);
    return national.length === 9 && isValidPtNationalDigits(national);
  }
  return parsed.digits.length >= 8 && parsed.digits.length <= 15;
}

/**
 * Normalize for storage: strip decoration; keep a leading + for international
 * numbers; leave PT 9-digit nationals as digits. Returns null when blank.
 */
export function normalizePhone(value: string | null | undefined): string | null {
  const parsed = parsePhone(value);
  if (!parsed || !parsed.digits) return null;
  if (!isValidPhone(value)) return null;
  if (parsed.international) return `+${parsed.digits}`;
  return parsed.digits;
}
