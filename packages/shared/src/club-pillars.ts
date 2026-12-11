/** Lucide icon names allowed for Home «O clube» pillar cards (combat-sports club). */
export const CLUB_PILLAR_ICONS = [
  "crosshair",
  "sparkles",
  "shield",
  "dumbbell",
  "flame",
  "heart",
  "trophy",
  "users",
  "medal",
] as const;

export type ClubPillarIcon = (typeof CLUB_PILLAR_ICONS)[number];

export const CLUB_PILLAR_COUNT = 3 as const;

export const CLUB_PILLAR_TITLE_MAX = 40;
export const CLUB_PILLAR_TEXT_MAX = 180;
export const CLUB_HEADING_MAX = 40;
export const CLUB_LINK_LABEL_MAX = 80;

/** Default icons matching the current hardcoded HomeClubSection order. */
export const DEFAULT_CLUB_PILLAR_ICONS: readonly ClubPillarIcon[] = [
  "crosshair",
  "sparkles",
  "shield",
];

export function isClubPillarIcon(value: unknown): value is ClubPillarIcon {
  return (
    typeof value === "string" &&
    (CLUB_PILLAR_ICONS as readonly string[]).includes(value)
  );
}

/** Returns an allowlisted icon, or the default for that slot (1–3), never an arbitrary string. */
export function resolveClubPillarIcon(
  value: string | null | undefined,
  slotIndex: number,
): ClubPillarIcon {
  if (isClubPillarIcon(value)) return value;
  const fallback = DEFAULT_CLUB_PILLAR_ICONS[slotIndex] ?? DEFAULT_CLUB_PILLAR_ICONS[0];
  return fallback;
}
