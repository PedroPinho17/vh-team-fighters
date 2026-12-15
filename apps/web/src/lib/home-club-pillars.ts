import { DEFAULT_CLUB_PILLAR_ICONS, type ClubPillarIcon } from "@vh/shared";
import { CONTACT_HOME_COPY } from "@/lib/i18n/contact-home";
import { localize } from "@/lib/i18n/pack";

export type ClubPillarFormSlot = {
  icon: ClubPillarIcon;
  title: string;
  text: string;
};

/** Portuguese UI_COPY defaults used by «Repor textos originais» and empty admin fields. */
export function defaultClubPillarsPt(): ClubPillarFormSlot[] {
  const copy = localize(CONTACT_HOME_COPY.home, "pt");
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
  return localize(CONTACT_HOME_COPY.home.club, "pt");
}

export function defaultClubLinkLabelPt(): string {
  return localize(CONTACT_HOME_COPY.home.clubLink, "pt");
}

export const CLUB_PILLAR_SLOTS = [1, 2, 3] as const satisfies ReadonlyArray<1 | 2 | 3>;

export type ClubPillarSlot = (typeof CLUB_PILLAR_SLOTS)[number];

export type HomeClubPillarsFieldValues = {
  clubHeading: string;
  clubLinkLabel: string;
  clubPillar1Icon: string;
  clubPillar1Title: string;
  clubPillar1Text: string;
  clubPillar2Icon: string;
  clubPillar2Title: string;
  clubPillar2Text: string;
  clubPillar3Icon: string;
  clubPillar3Title: string;
  clubPillar3Text: string;
};

export const HOME_CLUB_PILLAR_FIELD_KEYS = [
  "clubHeading",
  "clubLinkLabel",
  "clubPillar1Icon",
  "clubPillar1Title",
  "clubPillar1Text",
  "clubPillar2Icon",
  "clubPillar2Title",
  "clubPillar2Text",
  "clubPillar3Icon",
  "clubPillar3Title",
  "clubPillar3Text",
] as const satisfies ReadonlyArray<keyof HomeClubPillarsFieldValues>;

/** Admin form values pre-filled with the pt UI_COPY texts and default icons. */
export function homeClubPillarsDefaults(): HomeClubPillarsFieldValues {
  const pillars = defaultClubPillarsPt();
  return {
    clubHeading: defaultClubHeadingPt(),
    clubLinkLabel: defaultClubLinkLabelPt(),
    clubPillar1Icon: pillars[0].icon,
    clubPillar1Title: pillars[0].title,
    clubPillar1Text: pillars[0].text,
    clubPillar2Icon: pillars[1].icon,
    clubPillar2Title: pillars[1].title,
    clubPillar2Text: pillars[1].text,
    clubPillar3Icon: pillars[2].icon,
    clubPillar3Title: pillars[2].title,
    clubPillar3Text: pillars[2].text,
  };
}

/**
 * Value to store for one «O clube» field. Blank or unchanged pt default → NULL, so the
 * public site keeps the UI_COPY of each locale (EN/ES/FR) instead of freezing the pt text.
 */
export function clubPillarFieldForSave(
  key: keyof HomeClubPillarsFieldValues,
  value: string,
): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed === homeClubPillarsDefaults()[key] ? null : trimmed;
}
