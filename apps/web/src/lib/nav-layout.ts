/**
 * Public header: the breakpoint at which the full nav fits next to the brand.
 * Estimated from the labels (12px uppercase DM Sans, 0.1em tracking ≈ 9px per character,
 * plus 16px gap + 2px slack per item, and ~220px for the logo block and spacing). Below it the
 * header shows the menu button, so the logo and links never overlap.
 */
export type NavBreakpoint = "lg" | "xl" | "never";

const CHAR_PX = 9;
/** Matches the header `gap-2` plus a little slack. */
const ITEM_GAP_PX = 10;
const BRAND_PX = 220;
/** Compact PT | EN | ES | FR control reserved beside the desktop nav (pointer use). */
export const LANGUAGE_SWITCHER_PX = 112;
/** Each language button in the mobile drawer is a full 44x44px touch target. */
export const LANGUAGE_TOUCH_PX = 44;
const LANGUAGE_TOUCH_GAP_PX = 8;
/** Usable header width (container max-w-7xl = 1280px, px-5) at each breakpoint. */
const USABLE: Array<[NavBreakpoint, number]> = [
  ["lg", 1024 - 40],
  ["xl", 1280 - 40],
];

export function estimateNavWidth(labels: string[]): number {
  const chars = labels.reduce((sum, l) => sum + l.trim().length, 0);
  return Math.ceil(chars * CHAR_PX + labels.length * ITEM_GAP_PX + BRAND_PX);
}

export function desktopNavBreakpoint(labels: string[], reservedPx = 0): NavBreakpoint {
  const needed = estimateNavWidth(labels) + reservedPx;
  for (const [bp, room] of USABLE) if (needed <= room) return bp;
  return "never";
}

/**
 * Below the desktop-nav breakpoint the header bar holds only logo, brand and the
 * menu button; the language switcher lives in the drawer with 44px targets.
 */
export function mobileHeaderFits(viewport = 375): boolean {
  const inner = viewport - 40;
  const logo = 44;
  const brand = 104;
  const button = 44;
  const gaps = 12 + 8;
  return logo + brand + gaps + button <= inner;
}

/** Width of the drawer row with four 44px language buttons. */
export function drawerLanguageRowPx(count = 4): number {
  return count * LANGUAGE_TOUCH_PX + (count - 1) * LANGUAGE_TOUCH_GAP_PX;
}

/** Static class names per breakpoint (Tailwind only sees literal strings). */
export const NAV_CLASSES: Record<NavBreakpoint, { nav: string; toggle: string }> = {
  lg: { nav: "hidden lg:flex", toggle: "lg:hidden" },
  xl: { nav: "hidden xl:flex", toggle: "xl:hidden" },
  never: { nav: "hidden", toggle: "" },
};
