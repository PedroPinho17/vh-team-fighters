/** Shared form UX helpers for admin and public forms (pt-PT). */

/** Trim text; emails are also lowercased. */
export function normalizeTextInput(value: string, kind: "text" | "email" = "text"): string {
  const trimmed = value.trim();
  return kind === "email" ? trimmed.toLowerCase() : trimmed;
}

/** Focus the first invalid control in a form (aria-invalid or :invalid). */
export function focusFirstInvalidField(
  root: ParentNode | null | undefined,
): HTMLElement | null {
  if (!root) return null;
  const candidates = root.querySelectorAll<HTMLElement>(
    '[aria-invalid="true"], :invalid',
  );
  for (const el of candidates) {
    const maybeInput = el as HTMLInputElement;
    if (typeof maybeInput.type === "string" && maybeInput.type === "hidden") continue;
    if (typeof el.focus === "function") {
      el.focus();
      return el;
    }
  }
  return null;
}

/** Nest / API messages → field map when keys are known; otherwise a form-level message. */
export function parseApiValidationMessages(
  message: string | string[] | undefined,
  fieldNames: string[] = [],
): { fields: Record<string, string>; form?: string } {
  const parts = Array.isArray(message)
    ? message.filter((m): m is string => typeof m === "string" && m.trim() !== "")
    : typeof message === "string" && message.trim()
      ? [message]
      : [];
  if (!parts.length) return { fields: {} };

  const fields: Record<string, string> = {};
  const leftovers: string[] = [];
  for (const part of parts) {
    const matched = fieldNames.find((name) =>
      part.toLowerCase().includes(name.toLowerCase()),
    );
    if (matched && !fields[matched]) fields[matched] = part;
    else leftovers.push(part);
  }
  return {
    fields,
    form: leftovers.length ? leftovers.join(" ") : undefined,
  };
}

/** Shape check before sending (the API validates again): something@domain.tld, no spaces. */
export function isPlausibleEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

/** Guard against double submit: returns false if already busy. */
export function beginSubmit(busy: boolean, setBusy: (v: boolean) => void): boolean {
  if (busy) return false;
  setBusy(true);
  return true;
}
