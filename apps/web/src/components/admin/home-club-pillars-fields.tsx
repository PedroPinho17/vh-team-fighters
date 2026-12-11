"use client";

import {
  CLUB_HEADING_MAX,
  CLUB_LINK_LABEL_MAX,
  CLUB_PILLAR_TEXT_MAX,
  CLUB_PILLAR_TITLE_MAX,
  type ClubPillarIcon,
} from "@vh/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FieldHint, FieldLabel } from "@/components/ui/field";
import {
  CLUB_PILLAR_ICONS,
  CLUB_PILLAR_ICON_LABELS_PT,
  ClubPillarIconView,
} from "@/lib/club-pillar-icons";
import {
  CLUB_PILLAR_SLOTS,
  defaultClubHeadingPt,
  defaultClubLinkLabelPt,
  defaultClubPillarsPt,
  type ClubPillarSlot,
} from "@/lib/home-club-pillars";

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

type Props = {
  values: HomeClubPillarsFieldValues;
  onChange: <K extends keyof HomeClubPillarsFieldValues>(
    key: K,
    value: HomeClubPillarsFieldValues[K],
  ) => void;
  onResetDefaults: () => void;
};

function pillarKeys(slot: ClubPillarSlot) {
  return {
    icon: `clubPillar${slot}Icon` as const,
    title: `clubPillar${slot}Title` as const,
    text: `clubPillar${slot}Text` as const,
  };
}

function CharCount({ value, max }: { value: string; max: number }) {
  const len = value.length;
  return (
    <span className="text-xs text-muted" aria-live="polite">
      {len}/{max}
    </span>
  );
}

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

export function HomeClubPillarsFields({ values, onChange, onResetDefaults }: Props) {
  return (
    <section className="space-y-5 rounded-md border border-line bg-panel p-5 text-cream md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl tracking-wide">O clube</h2>
          <p className="mt-1 text-sm text-muted">
            Título, atalho para a história e os três cartões da secção «O clube».
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onResetDefaults}>
          Repor textos originais
        </Button>
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor="clubHeading" required>
          Título da secção
        </FieldLabel>
        <Input
          id="clubHeading"
          name="clubHeading"
          value={values.clubHeading}
          maxLength={CLUB_HEADING_MAX}
          onChange={(e) => onChange("clubHeading", e.target.value)}
          aria-describedby="clubHeading-count"
        />
        <div id="clubHeading-count">
          <CharCount value={values.clubHeading} max={CLUB_HEADING_MAX} />
        </div>
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor="clubLinkLabel" required>
          Texto do atalho para a história
        </FieldLabel>
        <Input
          id="clubLinkLabel"
          name="clubLinkLabel"
          value={values.clubLinkLabel}
          maxLength={CLUB_LINK_LABEL_MAX}
          onChange={(e) => onChange("clubLinkLabel", e.target.value)}
          aria-describedby="clubLinkLabel-hint clubLinkLabel-count"
        />
        <FieldHint id="clubLinkLabel-hint">
          Só aparece no site se o módulo História estiver ligado.
        </FieldHint>
        <div id="clubLinkLabel-count">
          <CharCount value={values.clubLinkLabel} max={CLUB_LINK_LABEL_MAX} />
        </div>
      </div>

      <ul className="grid gap-4 md:grid-cols-3">
        {CLUB_PILLAR_SLOTS.map((slot) => {
          const keys = pillarKeys(slot);
          const icon = values[keys.icon];
          const title = values[keys.title];
          const text = values[keys.text];
          return (
            <li
              key={slot}
              className="space-y-3 rounded-md border border-line bg-ink/40 p-4"
            >
              <p className="text-sm font-medium text-cream">Cartão {slot}</p>

              <fieldset className="space-y-2">
                <legend className="text-sm text-muted">Ícone</legend>
                <div
                  className="grid grid-cols-3 gap-2"
                  role="radiogroup"
                  aria-label={`Ícone do cartão ${slot}`}
                >
                  {CLUB_PILLAR_ICONS.map((name) => {
                    const selected = icon === name;
                    return (
                      <button
                        key={name}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        aria-label={CLUB_PILLAR_ICON_LABELS_PT[name]}
                        title={CLUB_PILLAR_ICON_LABELS_PT[name]}
                        onClick={() => onChange(keys.icon, name as ClubPillarIcon)}
                        className={
                          selected
                            ? "flex min-h-11 items-center justify-center rounded border border-accent bg-accent/20 text-accent-bright"
                            : "flex min-h-11 items-center justify-center rounded border border-line text-muted hover:border-accent/60 hover:text-cream"
                        }
                      >
                        <ClubPillarIconView
                          name={name}
                          slotIndex={slot - 1}
                          className="h-5 w-5"
                        />
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div className="space-y-2">
                <FieldLabel htmlFor={keys.title} required>
                  Título
                </FieldLabel>
                <Input
                  id={keys.title}
                  name={keys.title}
                  value={title}
                  maxLength={CLUB_PILLAR_TITLE_MAX}
                  onChange={(e) => onChange(keys.title, e.target.value)}
                  aria-describedby={`${keys.title}-count`}
                />
                <div id={`${keys.title}-count`}>
                  <CharCount value={title} max={CLUB_PILLAR_TITLE_MAX} />
                </div>
              </div>

              <div className="space-y-2">
                <FieldLabel htmlFor={keys.text} required>
                  Texto
                </FieldLabel>
                <Textarea
                  id={keys.text}
                  name={keys.text}
                  value={text}
                  rows={4}
                  maxLength={CLUB_PILLAR_TEXT_MAX}
                  onChange={(e) => onChange(keys.text, e.target.value)}
                  aria-describedby={`${keys.text}-count`}
                />
                <div id={`${keys.text}-count`}>
                  <CharCount value={text} max={CLUB_PILLAR_TEXT_MAX} />
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <div>
        <p className="mb-3 text-sm text-muted">Pré-visualização</p>
        <ul
          className="grid gap-4 sm:grid-cols-3"
          data-testid="home-club-pillars-preview"
        >
          {CLUB_PILLAR_SLOTS.map((slot) => {
            const keys = pillarKeys(slot);
            return (
              <li
                key={slot}
                className="rounded-xl border border-line bg-ink p-5"
                data-testid="home-club-pillar-preview"
              >
                <ClubPillarIconView
                  name={values[keys.icon]}
                  slotIndex={slot - 1}
                  className="h-6 w-6 text-accent-bright"
                />
                <h3 className="mt-4 font-display text-xl tracking-wide text-cream">
                  {values[keys.title] || "—"}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  {values[keys.text] || "—"}
                </p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
