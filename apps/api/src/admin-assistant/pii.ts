import { FORBIDDEN_PII_KEYS } from "./assistant.types";

/** Recursively detect forbidden PII keys in a JSON-like value. */
export function collectForbiddenPiiKeys(
  value: unknown,
  found = new Set<string>(),
): string[] {
  if (value == null) return [...found];
  if (Array.isArray(value)) {
    for (const item of value) collectForbiddenPiiKeys(item, found);
    return [...found];
  }
  if (typeof value === "object") {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if ((FORBIDDEN_PII_KEYS as readonly string[]).includes(key)) {
        found.add(key);
      }
      collectForbiddenPiiKeys(child, found);
    }
  }
  return [...found];
}

export function assertNoPii(payload: unknown, context: string): void {
  const keys = collectForbiddenPiiKeys(payload);
  if (keys.length) {
    throw new Error(`PII proibida em ${context}: ${keys.join(", ")}`);
  }
}

export function eurosFromCents(cents: number): string {
  const whole = Math.trunc(cents / 100);
  const frac = String(Math.abs(cents % 100)).padStart(2, "0");
  return `${whole},${frac}`;
}
