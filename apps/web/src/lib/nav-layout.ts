/**
 * Public header: the breakpoint at which the full nav fits next to the brand.
 * Estimated from the labels (12px uppercase DM Sans, 0.1em tracking ≈ 9px per character,
 * plus 16px gap + 2px slack per item, and ~220px for the logo block and spacing). Below it the
 * header shows the menu button, so the logo and links never overlap.
 */
export type NavBreakpoint = "lg" | "xl" | "never";

const CHAR_PX = 9;
const ITEM_GAP_PX = 18;
const BRAND_PX = 220;
/** Usable header width (container max-w-7xl = 1280px, px-5) at each breakpoint. */
const USABLE: Array<[NavBreakpoint, number]> = [
  ["lg", 1024 - 40],
  ["xl", 1280 - 40],
];

export function estimateNavWidth(labels: string[]): number {
  const chars = labels.reduce((sum, l) => sum + l.trim().length, 0);
  return Math.ceil(chars * CHAR_PX + labels.length * ITEM_GAP_PX + BRAND_PX);
}

export function desktopNavBreakpoint(labels: string[]): NavBreakpoint {
  const needed = estimateNavWidth(labels);
  for (const [bp, room] of USABLE) if (needed <= room) return bp;
  return "never";
}

/** Static class names per breakpoint (Tailwind only sees literal strings). */
export const NAV_CLASSES: Record<NavBreakpoint, { nav: string; toggle: string }> = {
  lg: { nav: "hidden lg:flex", toggle: "lg:hidden" },
  xl: { nav: "hidden xl:flex", toggle: "xl:hidden" },
  never: { nav: "hidden", toggle: "" },
};
