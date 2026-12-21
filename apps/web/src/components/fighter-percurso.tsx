"use client";

import { useId, useState } from "react";
import { ArrowUp } from "lucide-react";
import {
  fighterTimeline,
  fighterTimelineView,
  fillCopy,
  showTimelineYear,
  FIGHTER_TIMELINE_VISIBLE,
  type PublicPersonMilestone,
} from "@/lib/people-public";

export type FighterPercursoCopy = {
  percursoHeading: string;
  /** «{n} marcos» — shown beside the heading when expanded. */
  percursoCount: string;
  /** «Os {k} mais recentes de {n}» — shown beside the heading when collapsed. */
  percursoRecent: string;
  /** «Ver {n} marcos anteriores · desde {year}». */
  percursoEarlier: string;
  percursoShowRecent: string;
};

/**
 * Athlete Percurso inside the profile modal: a compact take on HistoryTimeline (red rail,
 * one dot per milestone). Renders nothing without milestones. Mount it with `key={person.id}`
 * so switching athlete starts collapsed again.
 */
export function FighterPercurso({
  milestones,
  copy,
}: {
  milestones: PublicPersonMilestone[] | null | undefined;
  copy: FighterPercursoCopy;
}) {
  const [expanded, setExpanded] = useState(false);
  const headingId = useId();
  const listId = useId();
  const timeline = fighterTimeline(milestones);
  if (!timeline.length) return null;

  const view = fighterTimelineView(timeline, expanded);
  const { shown, collapsible, total } = view;

  return (
    <section className="mt-8" aria-labelledby={headingId} data-testid="fighter-percurso">
      <div className="flex items-baseline justify-between gap-3">
        <p
          id={headingId}
          className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted"
        >
          {copy.percursoHeading}
        </p>
        {collapsible ? (
          <span className="text-xs text-muted" data-testid="fighter-percurso-count">
            {expanded
              ? fillCopy(copy.percursoCount, { n: total })
              : fillCopy(copy.percursoRecent, { k: FIGHTER_TIMELINE_VISIBLE, n: total })}
          </span>
        ) : null}
      </div>

      {collapsible && !expanded ? (
        <button
          type="button"
          className="mt-3 flex min-h-11 w-full items-center gap-2 rounded-lg border border-dashed border-line-strong px-3 text-left text-sm text-cream/80 transition hover:border-accent hover:text-cream"
          aria-expanded={false}
          aria-controls={listId}
          onClick={() => setExpanded(true)}
          data-testid="fighter-percurso-earlier"
        >
          <ArrowUp className="h-4 w-4 shrink-0" aria-hidden />
          {fillCopy(copy.percursoEarlier, { n: view.hiddenCount, year: view.firstYear ?? "" })}
        </button>
      ) : null}

      <ol id={listId} className="relative mt-4 pl-1" data-testid="fighter-percurso-list">
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-2.5 left-[0.6875rem] top-2.5 w-px bg-accent/60"
        />
        {shown.map((m, i) => {
          const showYear = showTimelineYear(shown, i);
          return (
            <li
              key={m.id}
              className="relative grid grid-cols-1 items-baseline pb-[18px] pl-[30px] last:pb-0 md:grid-cols-[64px_1fr] md:gap-x-3.5 md:pl-[34px]"
              data-testid="fighter-percurso-item"
              data-highlight={m.highlight ? "true" : undefined}
            >
              <span
                aria-hidden
                className={
                  m.highlight
                    ? "absolute left-1.5 top-[7px] h-[11px] w-[11px] rounded-full bg-accent-bright shadow-[0_0_0_4px_var(--color-panel),0_0_0_6px_rgba(242,84,95,0.25)]"
                    : "absolute left-[7px] top-2 h-[9px] w-[9px] rounded-full bg-accent ring-4 ring-panel"
                }
              />
              {showYear ? (
                <span
                  className="mb-0.5 font-display text-[22px] leading-none tracking-wide text-accent-bright md:mb-0 md:text-[26px]"
                  data-testid="fighter-percurso-year"
                >
                  {m.year}
                </span>
              ) : (
                // Same year as the previous milestone: no repeated label, but the empty cell
                // keeps the md grid columns and screen readers still hear the year.
                <span>
                  <span className="sr-only">{m.year}</span>
                </span>
              )}
              <span className="text-[15px] font-semibold leading-snug text-cream">{m.title}</span>
              {m.detail ? (
                <span className="mt-0.5 text-[13px] leading-normal text-muted md:col-start-2">
                  {m.detail}
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>

      {collapsible && expanded ? (
        <button
          type="button"
          className="mt-2.5 inline-flex min-h-11 items-center gap-1.5 text-[13px] font-semibold uppercase tracking-[0.08em] text-accent-bright transition hover:text-white"
          aria-expanded
          aria-controls={listId}
          onClick={() => setExpanded(false)}
          data-testid="fighter-percurso-recent"
        >
          {copy.percursoShowRecent}
        </button>
      ) : null}
    </section>
  );
}
