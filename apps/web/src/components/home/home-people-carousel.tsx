"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  Children,
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

/** Up to this many people the carousel shows no arrows and no dots. */
export const HOME_PEOPLE_STATIC_MAX = 4;

type Props = {
  children: ReactNode;
  label: string;
  prevLabel: string;
  nextLabel: string;
  /** "Página {n} de {total}" */
  pageLabel: string;
};

type View = { page: number; pages: number; atStart: boolean; atEnd: boolean };

const ARROW =
  "absolute top-1/2 z-10 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-line-strong bg-panel text-cream shadow-lg shadow-black/40 transition hover:border-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/**
 * Horizontal scroll-snap carousel for the home "A nossa equipa" cards: 4 visible on desktop,
 * 3 below 1024 px, 2 below 768 px, 1.2 below 480 px. Arrows (desktop only) and dots move one
 * page at a time; ← → work when the region has focus; touch swipe is the native scroll.
 */
export function HomePeopleCarousel({ children, label, prevLabel, nextLabel, pageLabel }: Props) {
  const items = Children.toArray(children);
  const count = items.length;
  const controls = count > HOME_PEOPLE_STATIC_MAX;
  const trackRef = useRef<HTMLDivElement>(null);
  const pageStepRef = useRef(0);
  const [view, setView] = useState<View>({
    page: 0,
    pages: controls ? Math.ceil(count / HOME_PEOPLE_STATIC_MAX) : 1,
    atStart: true,
    atEnd: !controls,
  });

  const measure = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const first = el.firstElementChild as HTMLElement | null;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const cardStep = (first?.offsetWidth ?? 0) + gap;
    if (!first || cardStep <= gap || el.clientWidth <= 0) return;
    const visible = Math.max(1, Math.floor((el.clientWidth + gap + 1) / cardStep));
    const pages = Math.max(1, Math.ceil(count / visible));
    pageStepRef.current = visible * cardStep;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const atStart = el.scrollLeft <= 2;
    const atEnd = el.scrollLeft >= maxScroll - 2;
    const page = atEnd ? pages - 1 : Math.min(pages - 1, Math.round(el.scrollLeft / pageStepRef.current));
    setView((prev) =>
      prev.page === page && prev.pages === pages && prev.atStart === atStart && prev.atEnd === atEnd
        ? prev
        : { page, pages, atStart, atEnd },
    );
  }, [count]);

  useEffect(() => {
    if (!controls) return;
    const el = trackRef.current;
    if (!el) return;
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    // First measure on the next frame, not during hydration: reading layout here forces a reflow.
    schedule();
    el.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [controls, measure]);

  function goTo(page: number) {
    const el = trackRef.current;
    if (!el) return;
    const target = Math.max(0, Math.min(view.pages - 1, page));
    const step = pageStepRef.current || el.clientWidth;
    el.scrollTo({ left: target * step, behavior: "smooth" });
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (!controls || e.target !== e.currentTarget) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      goTo(view.page + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      goTo(view.page - 1);
    }
  }

  const canScroll = controls && view.pages > 1;

  return (
    <div>
      <div className="relative">
        <div
          ref={trackRef}
          role="region"
          aria-label={label}
          tabIndex={0}
          onKeyDown={onKeyDown}
          data-testid="home-people-track"
          className={cn(
            "grid snap-x snap-mandatory grid-flow-col gap-5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            "auto-cols-[calc((100%_-_20px)/1.2)] min-[480px]:auto-cols-[calc((100%_-_20px)/2)] md:auto-cols-[calc((100%_-_40px)/3)] lg:auto-cols-[calc((100%_-_60px)/4)]",
            "rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent",
          )}
        >
          {items.map((item, index) => (
            <div key={index} className="flex snap-start">
              {item}
            </div>
          ))}
        </div>
        {canScroll && !view.atStart ? (
          <button
            type="button"
            aria-label={prevLabel}
            onClick={() => goTo(view.page - 1)}
            className={cn(ARROW, "left-0 -translate-x-1/2 lg:flex")}
          >
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
        ) : null}
        {canScroll && !view.atEnd ? (
          <button
            type="button"
            aria-label={nextLabel}
            onClick={() => goTo(view.page + 1)}
            className={cn(ARROW, "right-0 translate-x-1/2 lg:flex")}
          >
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
        ) : null}
      </div>
      {canScroll ? (
        <div className="mt-6 flex items-center justify-center gap-1" data-testid="home-people-dots">
          {Array.from({ length: view.pages }, (_, i) => (
            <button
              key={i}
              type="button"
              aria-label={pageLabel.replaceAll("{n}", String(i + 1)).replaceAll("{total}", String(view.pages))}
              aria-current={i === view.page ? "true" : undefined}
              onClick={() => goTo(i)}
              className="flex h-6 items-center justify-center px-1"
            >
              <span
                aria-hidden
                className={cn(
                  "block h-2 rounded-full transition-all",
                  i === view.page ? "w-6 bg-accent" : "w-2 bg-line-strong",
                )}
              />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
