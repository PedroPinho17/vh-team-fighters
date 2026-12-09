"use client";

import { useId, useMemo, useState } from "react";
import { ChevronDown, Image as ImageIcon } from "lucide-react";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type HistoryTimelineMilestone = {
  id: string;
  year: number;
  title: string;
  body: string;
  /** Resolved public media URL (server), not a raw storage key. */
  imageUrl?: string | null;
};

type Props = {
  locale: PublicLocale;
  milestones: HistoryTimelineMilestone[];
  /** Section heading (already localized). */
  heading: string;
};

export function HistoryTimeline({ locale, milestones, heading }: Props) {
  const copy = t(locale).history;
  const baseId = useId();
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set());

  const allOpen = useMemo(
    () => milestones.length > 0 && milestones.every((m) => openIds.has(m.id)),
    [milestones, openIds],
  );

  if (!milestones.length) return null;

  function toggle(id: string) {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (allOpen) {
      setOpenIds(new Set());
      return;
    }
    setOpenIds(new Set(milestones.map((m) => m.id)));
  }

  return (
    <section className="mt-16" data-testid="history-timeline">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 className="font-display text-4xl tracking-wide">{heading}</h2>
        <button
          type="button"
          onClick={toggleAll}
          className="min-h-11 border border-line px-3 py-1.5 text-xs uppercase tracking-widest text-muted transition hover:border-cream/40 hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:pointer-fine:min-h-0"
          data-testid="history-timeline-toggle-all"
        >
          {allOpen ? copy.collapseAll : copy.expandAll}
        </button>
      </div>

      <ol className="relative mt-10 space-y-6 md:space-y-0">
        {/* Axis: left rail on mobile, centered on desktop */}
        <span
          aria-hidden
          className="pointer-events-none absolute left-3 top-2 bottom-2 w-px bg-accent/50 md:left-1/2 md:-translate-x-1/2"
        />

        {milestones.map((m, index) => {
          const open = openIds.has(m.id);
          const panelId = `${baseId}-panel-${m.id}`;
          const leftSide = index % 2 === 0;
          const hasPhoto = Boolean(m.imageUrl);

          return (
            <li
              key={m.id}
              className={cn(
                "relative pl-8 md:grid md:grid-cols-2 md:gap-10 md:py-5 md:pl-0",
              )}
              data-side={leftSide ? "left" : "right"}
            >
              <span
                aria-hidden
                className="absolute left-3 top-6 z-10 h-3 w-3 -translate-x-1/2 rounded-full bg-accent ring-4 ring-ink md:left-1/2 md:top-8"
              />

              {/*
                Single card: full width under the left rail on mobile;
                on desktop, place in column 1 (even) or column 2 (odd).
              */}
              <article
                className={cn(
                  "border border-line bg-panel md:max-w-xl",
                  open && "border-line-strong",
                  leftSide
                    ? "md:col-start-1 md:mr-auto md:pr-2"
                    : "md:col-start-2 md:ml-auto md:pl-2",
                )}
                data-testid={`history-milestone-${m.id}`}
              >
                <h3 className="m-0">
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={panelId}
                    onClick={() => toggle(m.id)}
                    className="flex w-full items-start gap-3 px-4 py-4 text-left transition hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-4xl leading-none tracking-wide text-accent-bright md:text-5xl">
                        {m.year}
                      </p>
                      <span className="mt-2 block text-lg font-semibold text-cream">
                        {m.title}
                      </span>
                      {hasPhoto ? (
                        <span className="mt-2 inline-flex items-center gap-1.5 text-[11px] uppercase tracking-widest text-muted">
                          <ImageIcon className="h-3.5 w-3.5" aria-hidden />
                          {copy.hasPhoto}
                        </span>
                      ) : null}
                    </div>
                    <ChevronDown
                      aria-hidden
                      className={cn(
                        "mt-1 h-5 w-5 shrink-0 text-muted transition-transform duration-200",
                        open && "rotate-180 text-cream",
                      )}
                    />
                  </button>
                </h3>

                {open ? (
                  <div
                    id={panelId}
                    role="region"
                    className="border-t border-line px-4 pb-4 pt-3"
                  >
                    <p className="text-cream/80">{m.body}</p>
                    {m.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={m.imageUrl}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="mt-4 aspect-[16/10] w-full max-w-md object-cover"
                        data-testid={`history-milestone-image-${m.id}`}
                      />
                    ) : null}
                  </div>
                ) : null}
              </article>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
