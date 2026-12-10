/** Clear pt-PT message for an invalid Portuguese NIF. */
export const INVALID_NIF_MESSAGE = "NIF inválido. Verifica os 9 dígitos.";

/** Person / entity first digits accepted by AT (Autoridade Tributária). */
const VALID_NIF_PREFIXES = new Set(["1", "2", "3", "5", "6", "8", "9"]);

/** Digits only (spaces stripped). */
export function digitsOnlyNif(value: string | null | undefined): string {
  return String(value ?? "").replace(/\s+/g, "");
}

/**
 * Portuguese NIF check-digit (modulo 11).
 * Blank is allowed when the field is optional; non-empty values must be 9 digits
 * with a valid prefix and check digit.
 */
export function isValidPtNif(value: string | null | undefined): boolean {
  const raw = digitsOnlyNif(value);
  if (!raw) return true;
  if (!/^\d{9}$/.test(raw)) return false;
  if (!VALID_NIF_PREFIXES.has(raw[0]!)) return false;

  let sum = 0;
  for (let i = 0; i < 8; i += 1) {
    sum += Number(raw[i]) * (9 - i);
  }
  const rem = sum % 11;
  const check = rem === 0 || rem === 1 ? 0 : 11 - rem;
  return check === Number(raw[8]);
}

/** Normalize for storage: digits only, or null when blank. */
export function normalizePtNif(value: string | null | undefined): string | null {
  const raw = digitsOnlyNif(value);
  return raw ? raw : null;
}
