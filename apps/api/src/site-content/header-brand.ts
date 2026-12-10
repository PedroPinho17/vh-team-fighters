/** Defaults for the public crest wordmark (two stacked lines). */
export const HEADER_BRAND_LINE1_DEFAULT = "VH TEAM";
export const HEADER_BRAND_LINE2_DEFAULT = "FIGHTERS";

export const HEADER_BRAND_SUPER_ADMIN_ONLY =
  "Só um Super Administrador pode alterar o nome no cabeçalho.";

export const HEADER_BRAND_MAX_LENGTH = 40;

/** Trim and cap length; never returns null. */
export function normalizeHeaderBrandLine(value: string | null | undefined): string {
  return String(value ?? "")
    .trim()
    .slice(0, HEADER_BRAND_MAX_LENGTH);
}

/** Effective stored/default value used for comparisons. */
export function effectiveHeaderBrandLine(
  value: string | null | undefined,
  fallback: string,
): string {
  const trimmed = normalizeHeaderBrandLine(value);
  return trimmed || fallback;
}

/** Accessible / full name from the two lines (e.g. «VH TEAM FIGHTERS»). */
export function headerBrandAccessibleName(line1?: string | null, line2?: string | null): string {
  const primary = effectiveHeaderBrandLine(line1, HEADER_BRAND_LINE1_DEFAULT);
  // Omitted / null → default second line; explicit "" → single-line name.
  const secondary =
    line2 === undefined || line2 === null
      ? HEADER_BRAND_LINE2_DEFAULT
      : normalizeHeaderBrandLine(line2);
  return secondary ? `${primary} ${secondary}` : primary;
}
