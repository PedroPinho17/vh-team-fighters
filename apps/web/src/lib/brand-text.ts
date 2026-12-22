import { DEFAULT_BRAND_CONFIG, type BrandConfig } from "@vh/shared";

const DEFAULT_ASSOCIATION = DEFAULT_BRAND_CONFIG.associationName;
const DEFAULT_CLUB = DEFAULT_BRAND_CONFIG.clubName;
const DEFAULT_LOCATION = DEFAULT_BRAND_CONFIG.location;

/** True when the brand only uses the default texts, so the copy needs no rewrite. */
function isDefaultBrandText(brand: BrandConfig): boolean {
  return (
    brand.clubName === DEFAULT_CLUB &&
    brand.associationName === DEFAULT_ASSOCIATION &&
    brand.location === DEFAULT_LOCATION
  );
}

/**
 * Swaps the default club texts written in the copy («Associação VH Team Fighters», «VH Team
 * Fighters», «Lobão») for the brand's. With the default brand the text comes back unchanged.
 */
export function brandText(text: string, brand: BrandConfig): string {
  if (isDefaultBrandText(brand)) return text;
  return text
    .split(DEFAULT_ASSOCIATION)
    .map((part) => part.split(DEFAULT_CLUB).join(brand.clubName).split(DEFAULT_LOCATION).join(brand.location))
    .join(brand.associationName);
}

/** CSS custom properties for a custom accent; empty with the default colours (globals.css rules). */
export function brandAccentStyle(brand: BrandConfig): Record<string, string> {
  const style: Record<string, string> = {};
  if (brand.accent !== DEFAULT_BRAND_CONFIG.accent) {
    const r = Number.parseInt(brand.accent.slice(1, 3), 16);
    const g = Number.parseInt(brand.accent.slice(3, 5), 16);
    const b = Number.parseInt(brand.accent.slice(5, 7), 16);
    style["--accent"] = brand.accent;
    style["--accent-soft"] = `rgba(${r}, ${g}, ${b}, 0.12)`;
    style["--accent-bright"] = `color-mix(in srgb, ${brand.accent} 70%, #ffffff)`;
  }
  if (brand.accentStrong !== DEFAULT_BRAND_CONFIG.accentStrong) {
    style["--accent-strong"] = brand.accentStrong;
  }
  return style;
}
