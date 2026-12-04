/** Keyword presets for CSS `background-position` (single or corner pairs). */
export const HERO_IMAGE_POSITION_KEYWORDS = [
  "center",
  "top",
  "bottom",
  "left",
  "right",
  "top left",
  "top right",
  "bottom left",
  "bottom right",
  "top center",
  "bottom center",
  "center left",
  "center right",
] as const;

export type HeroImagePositionKeyword = (typeof HERO_IMAGE_POSITION_KEYWORDS)[number];

const KEYWORD_SET = new Set<string>(HERO_IMAGE_POSITION_KEYWORDS);

/** One percentage 0–100 inclusive. */
const PCT = /^(?:100|[1-9]?\d)%$/;

/** `x% y%` with each axis 0–100. */
const PCT_PAIR = /^(?:100|[1-9]?\d)%\s+(?:100|[1-9]?\d)%$/;

/** True when value is a keyword, a corner pair, or `x% y%` (0–100). */
export function isHeroImagePosition(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const v = value.trim().toLowerCase().replace(/\s+/g, " ");
  if (!v) return false;
  if (KEYWORD_SET.has(v)) return true;
  if (PCT_PAIR.test(v)) return true;
  // Single percentage is not enough for background-position focal control.
  return false;
}

/** Normalize for storage/CSS; invalid or empty → `"center"`. */
export function normalizeHeroImagePosition(value: string | null | undefined): string {
  if (value == null) return "center";
  const v = value.trim().toLowerCase().replace(/\s+/g, " ");
  return isHeroImagePosition(v) ? v : "center";
}

export function isPercentHeroImagePosition(value: string): boolean {
  const v = value.trim().toLowerCase().replace(/\s+/g, " ");
  return PCT_PAIR.test(v);
}

/** Exported for tests that assert the percent grammar. */
export function isHeroImagePositionPercentToken(token: string): boolean {
  return PCT.test(token.trim());
}
