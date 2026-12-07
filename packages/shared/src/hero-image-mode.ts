/** How the homepage hero image is shown on the public site. */
export const HERO_IMAGE_MODES = ["BACKGROUND", "FEATURE"] as const;

export type HeroImageMode = (typeof HERO_IMAGE_MODES)[number];

export const DEFAULT_HERO_IMAGE_MODE: HeroImageMode = "BACKGROUND";

const MODE_SET = new Set<string>(HERO_IMAGE_MODES);

export function isHeroImageMode(value: unknown): value is HeroImageMode {
  return typeof value === "string" && MODE_SET.has(value);
}

/** Invalid or empty → BACKGROUND (current behaviour for existing rows). */
export function normalizeHeroImageMode(value: string | null | undefined): HeroImageMode {
  if (value == null) return DEFAULT_HERO_IMAGE_MODE;
  const v = value.trim().toUpperCase();
  return isHeroImageMode(v) ? v : DEFAULT_HERO_IMAGE_MODE;
}
