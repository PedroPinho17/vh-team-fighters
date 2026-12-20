"use client";

import { useCallback, useEffect, useId, useRef, useState, type RefObject } from "react";
import { Trophy, X } from "lucide-react";
import { FighterBio, type FighterBioCopy } from "@/components/fighter-bio";
import { FighterPercurso, type FighterPercursoCopy } from "@/components/fighter-percurso";
import { PersonPhoto } from "@/components/person-photo";
import { getFocusableElements, getNextFocus } from "@/lib/focus-trap";
import {
  displayPersonModalities,
  type PublicPerson,
} from "@/lib/people-public";
import { mediaUrl } from "@/lib/utils";

export type FighterProfileCopy = FighterBioCopy &
  FighterPercursoCopy & {
  titlesHeading: string;
  modalitiesHeading: string;
  modalitiesLabel: string;
  closeProfile: string;
  previous: string;
  next: string;
  of: string;
};

type Props = {
  people: PublicPerson[];
  index: number;
  open: boolean;
  onClose: () => void;
  onNavigate: (index: number) => void;
  copy: FighterProfileCopy;
  clubName?: string | null;
  /** Button that opened the dialog — focus returns here on close. */
  returnFocusRef: RefObject<HTMLElement | null>;
};

function fillOf(template: string, n: number, m: number): string {
  return template.replace("{n}", String(n)).replace("{m}", String(m));
}

/** Accessible fighter profile dialog with prev/next and focus trap. */
export function FighterProfileModal({
  people,
  index,
  open,
  onClose,
  onNavigate,
  copy,
  clubName,
  returnFocusRef,
}: Props) {
  const person = people[index] ?? null;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const alertId = useId();
  const cardRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  /** Desktop: more text below the fold of the scrolling column → show the bottom fade. */
  const [moreBelow, setMoreBelow] = useState(false);
  const personId = person?.id;

  const measure = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setMoreBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 4);
  }, []);

  // A new athlete starts at the top (mobile scrolls the whole sheet, desktop the text column).
  useEffect(() => {
    if (cardRef.current) cardRef.current.scrollTop = 0;
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    measure();
  }, [personId, measure]);

  // Expanding the biography or the Percurso changes the height: re-measure for the fade.
  useEffect(() => {
    const content = contentRef.current;
    if (!open || !content || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    return () => observer.disconnect();
  }, [open, personId, measure]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && person) {
      if (!dialog.open) dialog.showModal();
      const focusables = getFocusableElements<HTMLElement>([dialog]);
      focusables[0]?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, person]);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === "ArrowLeft" && index > 0) {
        event.preventDefault();
        onNavigate(index - 1);
        return;
      }
      if (event.key === "ArrowRight" && index < people.length - 1) {
        event.preventDefault();
        onNavigate(index + 1);
        return;
      }
      if (event.key !== "Tab") return;
      const items = getFocusableElements<HTMLElement>([dialog]);
      const next = getNextFocus(items, document.activeElement as HTMLElement | null, event.shiftKey);
      if (next) {
        event.preventDefault();
        next.focus();
      }
    };

    dialog.addEventListener("keydown", onKeyDown);
    return () => dialog.removeEventListener("keydown", onKeyDown);
  }, [open, index, people.length, onClose, onNavigate]);

  useEffect(() => {
    if (open) return;
    const trigger = returnFocusRef.current;
    if (trigger && typeof trigger.focus === "function") {
      trigger.focus();
    }
  }, [open, returnFocusRef]);

  if (!person) return null;

  const photo = mediaUrl(person.photoKey);
  const modalities = displayPersonModalities(person);
  const [primary, ...rest] = modalities;
  const prevDisabled = index <= 0;
  const nextDisabled = index >= people.length - 1;
  const nextPerson = !nextDisabled ? people[index + 1] : null;

  return (
    <dialog
      ref={dialogRef}
      className="fixed inset-0 z-50 m-0 flex h-full max-h-none w-full max-w-none items-center justify-center bg-ink/80 p-0 backdrop:bg-ink/80 open:flex"
      aria-modal="true"
      aria-labelledby={titleId}
      data-testid="fighter-profile-modal"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      {/* Mobile (< md): full-screen sheet that scrolls as one page; the header and the
          navigation stick to the top and bottom. Desktop: photo left, only the text scrolls. */}
      <div
        ref={cardRef}
        className="flex h-full w-full flex-col overflow-y-auto overscroll-contain bg-panel md:h-auto md:max-h-[min(920px,calc(100dvh-2rem))] md:max-w-[1080px] md:flex-row md:overflow-hidden md:rounded-2xl md:border md:border-line md:shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        data-testid="fighter-profile-card"
      >
        <div className="relative w-full shrink-0 md:w-[440px] md:self-stretch">
          <PersonPhoto
            src={photo}
            alt={person.name}
            sizes="(max-width: 768px) 100vw, 440px"
            clubName={clubName}
            className="aspect-auto h-[240px] md:h-full md:min-h-[520px]"
            imageClassName="object-[center_20%]"
          />
        </div>

        <div className="flex flex-1 flex-col md:min-h-0">
          <div
            className="sticky top-0 z-10 flex items-start justify-between gap-4 bg-gradient-to-b from-panel from-75% to-transparent px-6 pb-2.5 pt-5 md:static md:bg-none md:px-8 md:pb-0 md:pt-8"
            data-testid="fighter-profile-header"
          >
            <div className="flex flex-wrap gap-2">
              {primary ? (
                <span className="inline-flex rounded-full bg-accent px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-white">
                  {primary.name}
                </span>
              ) : null}
              {person.weightKg != null ? (
                <span className="inline-flex rounded-full bg-panel-2 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-cream">
                  {person.weightKg} kg
                </span>
              ) : null}
            </div>
            <button
              type="button"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-line-strong text-cream transition hover:border-accent hover:text-white"
              aria-label={copy.closeProfile}
              onClick={onClose}
              data-testid="fighter-profile-close"
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>

          <div className="relative flex flex-1 flex-col md:min-h-0">
            <div
              ref={scrollRef}
              onScroll={measure}
              className="px-6 pb-6 md:min-h-0 md:flex-1 md:overflow-y-auto md:px-8"
              data-testid="fighter-profile-scroll"
            >
              <div ref={contentRef}>
                <h2
                  id={titleId}
                  className="mt-4 font-display text-4xl tracking-wide text-cream uppercase sm:text-5xl md:text-[4.5rem] md:leading-none"
                >
                  {person.name}
                </h2>

                {!!person.titles?.length ? (
                  <div className="mt-8">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                      {copy.titlesHeading}
                    </p>
                    <ul className="mt-3 space-y-2">
                      {person.titles.map((title) => (
                        <li
                          key={title}
                          className="flex items-start gap-3 rounded-lg border border-accent/35 bg-accent-soft px-4 py-3 text-sm text-cream"
                        >
                          <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-accent-bright" aria-hidden />
                          <span>{title}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <FighterBio key={`bio-${person.id}`} bio={person.bio} id={alertId} copy={copy} />

                <FighterPercurso
                  key={`percurso-${person.id}`}
                  milestones={person.milestones}
                  copy={copy}
                />

                {modalities.length > 0 ? (
                  <div className="mt-8">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                      {copy.modalitiesHeading}
                    </p>
                    <ul className="mt-3 flex flex-wrap gap-2" aria-label={copy.modalitiesLabel}>
                      {primary ? (
                        <li className="rounded-full bg-accent px-3 py-1.5 text-xs uppercase tracking-wider text-white">
                          {primary.name}
                        </li>
                      ) : null}
                      {rest.map((m) => (
                        <li
                          key={m.id}
                          className="rounded-full bg-panel-2 px-3 py-1.5 text-xs uppercase tracking-wider text-cream/85"
                        >
                          {m.name}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </div>
            {moreBelow ? (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-12 bg-gradient-to-t from-panel to-transparent md:block"
                data-testid="fighter-profile-fade"
              />
            ) : null}
          </div>

          <div
            className="sticky bottom-0 z-10 flex items-center justify-between gap-3 border-t border-line bg-panel px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 md:static md:px-6 md:pb-4"
            data-testid="fighter-profile-footer"
          >
            <button
              type="button"
              className="inline-flex min-h-11 items-center rounded-md border border-line-strong px-3 text-sm text-cream transition enabled:hover:border-accent disabled:cursor-not-allowed disabled:opacity-40"
              disabled={prevDisabled}
              onClick={() => onNavigate(index - 1)}
              data-testid="fighter-profile-prev"
            >
              ← {copy.previous}
            </button>
            <p className="text-sm text-muted" data-testid="fighter-profile-position">
              {fillOf(copy.of, index + 1, people.length)}
            </p>
            <button
              type="button"
              className="inline-flex min-h-11 max-w-[45%] items-center truncate rounded-md border border-line-strong px-3 text-sm text-cream transition enabled:hover:border-accent disabled:cursor-not-allowed disabled:opacity-40"
              disabled={nextDisabled}
              onClick={() => onNavigate(index + 1)}
              data-testid="fighter-profile-next"
            >
              {nextPerson ? `${nextPerson.name} →` : `${copy.next} →`}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
