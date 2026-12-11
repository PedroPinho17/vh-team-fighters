"use client";

import { useRef, type KeyboardEvent } from "react";
import {
  CLUB_HEADING_MAX,
  CLUB_LINK_LABEL_MAX,
  CLUB_PILLAR_ICONS,
  CLUB_PILLAR_TEXT_MAX,
  CLUB_PILLAR_TITLE_MAX,
  resolveClubPillarIcon,
  type ClubPillarIcon,
} from "@vh/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FieldHint, FieldLabel } from "@/components/ui/field";
import { CLUB_PILLAR_ICON_LABELS_PT, ClubPillarIconView } from "@/lib/club-pillar-icons";
import {
  CLUB_PILLAR_SLOTS,
  homeClubPillarsDefaults,
  type ClubPillarSlot,
  type HomeClubPillarsFieldValues,
} from "@/lib/home-club-pillars";

export { homeClubPillarsDefaults, type HomeClubPillarsFieldValues };

type Props = {
  values: HomeClubPillarsFieldValues;
  onChange: <K extends keyof HomeClubPillarsFieldValues>(
    key: K,
    value: HomeClubPillarsFieldValues[K],
  ) => void;
  onResetDefaults: () => void;
};

const BLANK_HINT = "Se ficar em branco, o site usa o texto original (em todos os idiomas).";

function pillarKeys(slot: ClubPillarSlot) {
  return {
    icon: `clubPillar${slot}Icon` as const,
    title: `clubPillar${slot}Title` as const,
    text: `clubPillar${slot}Text` as const,
  };
}

function CharCount({ id, value, max }: { id: string; value: string; max: number }) {
  return (
    <p id={id} className="text-xs text-muted">
      {value.length} de {max} caracteres
    </p>
  );
}

const ICON_BUTTON_BASE =
  "flex min-h-11 items-center justify-center rounded border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

/** Radio group with roving focus: Tab enters once, arrows / Home / End move and select. */
function IconPicker({
  slot,
  value,
  onSelect,
}: {
  slot: ClubPillarSlot;
  value: string;
  onSelect: (icon: ClubPillarIcon) => void;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const selected = resolveClubPillarIcon(value, slot - 1);
  const selectedIndex = CLUB_PILLAR_ICONS.indexOf(selected);

  function move(e: KeyboardEvent<HTMLDivElement>) {
    const last = CLUB_PILLAR_ICONS.length - 1;
    const steps: Record<string, number> = {
      ArrowRight: selectedIndex + 1,
      ArrowDown: selectedIndex + 1,
      ArrowLeft: selectedIndex - 1,
      ArrowUp: selectedIndex - 1,
      Home: 0,
      End: last,
    };
    if (!(e.key in steps)) return;
    e.preventDefault();
    const next = (steps[e.key] + CLUB_PILLAR_ICONS.length) % CLUB_PILLAR_ICONS.length;
    onSelect(CLUB_PILLAR_ICONS[next]);
    refs.current[next]?.focus();
  }

  return (
    <div
      className="grid grid-cols-3 gap-2"
      role="radiogroup"
      aria-label={`Ícone do cartão ${slot}`}
      onKeyDown={move}
    >
      {CLUB_PILLAR_ICONS.map((name, index) => {
        const isSelected = name === selected;
        return (
          <button
            key={name}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-label={CLUB_PILLAR_ICON_LABELS_PT[name]}
            title={CLUB_PILLAR_ICON_LABELS_PT[name]}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onSelect(name)}
            className={
              isSelected
                ? `${ICON_BUTTON_BASE} border-accent bg-accent/20 text-accent-bright`
                : `${ICON_BUTTON_BASE} border-line text-muted hover:border-accent/60 hover:text-cream`
            }
          >
            <ClubPillarIconView name={name} slotIndex={slot - 1} className="h-5 w-5" />
          </button>
        );
      })}
    </div>
  );
}

export function HomeClubPillarsFields({ values, onChange, onResetDefaults }: Props) {
  return (
    <section className="space-y-5 rounded-md border border-line bg-panel p-5 text-cream md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl tracking-wide">O clube</h2>
          <p className="mt-1 text-sm text-muted">
            Título, atalho para a história e os três cartões da secção «O clube». {BLANK_HINT}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onResetDefaults}>
          Repor textos originais
        </Button>
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor="clubHeading">Título da secção</FieldLabel>
        <Input
          id="clubHeading"
          name="clubHeading"
          value={values.clubHeading}
          maxLength={CLUB_HEADING_MAX}
          onChange={(e) => onChange("clubHeading", e.target.value)}
          aria-describedby="clubHeading-count"
        />
        <CharCount id="clubHeading-count" value={values.clubHeading} max={CLUB_HEADING_MAX} />
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor="clubLinkLabel">Texto do atalho para a história</FieldLabel>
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
        <CharCount id="clubLinkLabel-count" value={values.clubLinkLabel} max={CLUB_LINK_LABEL_MAX} />
      </div>

      <ul className="grid gap-4 md:grid-cols-3">
        {CLUB_PILLAR_SLOTS.map((slot) => {
          const keys = pillarKeys(slot);
          const title = values[keys.title];
          const text = values[keys.text];
          return (
            <li key={slot} className="space-y-3 rounded-md border border-line bg-ink/40 p-4">
              <p className="text-sm font-medium text-cream">Cartão {slot}</p>

              <fieldset className="space-y-2">
                <legend className="text-sm text-muted">Ícone</legend>
                <IconPicker
                  slot={slot}
                  value={values[keys.icon]}
                  onSelect={(icon) => onChange(keys.icon, icon)}
                />
              </fieldset>

              <div className="space-y-2">
                <FieldLabel htmlFor={keys.title}>Título</FieldLabel>
                <Input
                  id={keys.title}
                  name={keys.title}
                  value={title}
                  maxLength={CLUB_PILLAR_TITLE_MAX}
                  onChange={(e) => onChange(keys.title, e.target.value)}
                  aria-describedby={`${keys.title}-count`}
                />
                <CharCount id={`${keys.title}-count`} value={title} max={CLUB_PILLAR_TITLE_MAX} />
              </div>

              <div className="space-y-2">
                <FieldLabel htmlFor={keys.text}>Texto</FieldLabel>
                <Textarea
                  id={keys.text}
                  name={keys.text}
                  value={text}
                  rows={4}
                  maxLength={CLUB_PILLAR_TEXT_MAX}
                  onChange={(e) => onChange(keys.text, e.target.value)}
                  aria-describedby={`${keys.text}-count`}
                />
                <CharCount id={`${keys.text}-count`} value={text} max={CLUB_PILLAR_TEXT_MAX} />
              </div>
            </li>
          );
        })}
      </ul>

      <div>
        <p className="mb-3 text-sm text-muted">Pré-visualização</p>
        <ul className="grid gap-4 sm:grid-cols-3" data-testid="home-club-pillars-preview">
          {CLUB_PILLAR_SLOTS.map((slot) => {
            const keys = pillarKeys(slot);
            const fallback = homeClubPillarsDefaults();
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
                  {values[keys.title].trim() || fallback[keys.title]}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  {values[keys.text].trim() || fallback[keys.text]}
                </p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
