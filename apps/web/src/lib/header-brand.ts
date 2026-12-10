export const HEADER_BRAND_LINE1_DEFAULT = "VH TEAM";
export const HEADER_BRAND_LINE2_DEFAULT = "FIGHTERS";

export function normalizeHeaderBrandLine(value: string | null | undefined): string {
  return String(value ?? "").trim();
}

export function resolveHeaderBrandLines(input?: {
  line1?: string | null;
  line2?: string | null;
}): { line1: string; line2: string } {
  const line1 = normalizeHeaderBrandLine(input?.line1) || HEADER_BRAND_LINE1_DEFAULT;
  // Omitted / null → default «FIGHTERS»; explicit "" → single-line lockup.
  const line2 =
    input?.line2 === undefined || input?.line2 === null
      ? HEADER_BRAND_LINE2_DEFAULT
      : normalizeHeaderBrandLine(input.line2);
  return { line1, line2 };
}

/** Accessible name combining both lines (e.g. «VH TEAM FIGHTERS»). */
export function headerBrandAccessibleName(input?: {
  line1?: string | null;
  line2?: string | null;
}): string {
  const { line1, line2 } = resolveHeaderBrandLines(input);
  return line2 ? `${line1} ${line2}` : line1;
}
