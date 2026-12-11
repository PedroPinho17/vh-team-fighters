import {
  CLUB_PILLAR_COUNT,
  DEFAULT_CLUB_PILLAR_ICONS,
  type ClubPillarIcon,
} from "@vh/shared";
import { t } from "@/lib/i18n";

export type ClubPillarFormSlot = {
  icon: ClubPillarIcon;
  title: string;
  text: string;
};

/** Portuguese UI_COPY defaults used by «Repor textos originais» and empty admin fields. */
export function defaultClubPillarsPt(): ClubPillarFormSlot[] {
  const copy = t("pt").home;
  return [
    {
      icon: DEFAULT_CLUB_PILLAR_ICONS[0],
      title: copy.pillarTechniqueTitle,
      text: copy.pillarTechniqueBody,
    },
    {
      icon: DEFAULT_CLUB_PILLAR_ICONS[1],
      title: copy.pillarFitnessTitle,
      text: copy.pillarFitnessBody,
    },
    {
      icon: DEFAULT_CLUB_PILLAR_ICONS[2],
      title: copy.pillarMindsetTitle,
      text: copy.pillarMindsetBody,
    },
  ];
}

export function defaultClubHeadingPt(): string {
  return t("pt").home.club;
}

export function defaultClubLinkLabelPt(): string {
  return t("pt").home.clubLink;
}

export const CLUB_PILLAR_SLOTS = [1, 2, 3] as const satisfies ReadonlyArray<
  1 | 2 | 3
>;

export type ClubPillarSlot = (typeof CLUB_PILLAR_SLOTS)[number];

export function assertPillarCount(count: number): asserts count is typeof CLUB_PILLAR_COUNT {
  if (count !== CLUB_PILLAR_COUNT) {
    throw new Error(`Expected ${CLUB_PILLAR_COUNT} club pillars, got ${count}`);
  }
}
