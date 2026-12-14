"use client";

import { MediaImage } from "@/components/ui/media-image";
import { useEffect, useRef, useState } from "react";
import {
  associationAnnouncementDismissKey,
  fillAssociationCopy,
  type AssociationEventState,
} from "@/lib/association-public";
import type { PublicLocale } from "@/lib/locale";

const STORAGE_KEY = "vh.associationAnnouncement.dismissed";

/**
 * CSS custom property with the bar's visible height in px (0 when hidden or scrolled away).
 * The fixed SiteHeader and its mobile drawer use it as their top offset, so the bar sits
 * above the navbar instead of underneath it.
 */
export const ANNOUNCEMENT_OFFSET_VAR = "--announcement-offset";

function setAnnouncementOffset(px: number) {
  document.documentElement.style.setProperty(ANNOUNCEMENT_OFFSET_VAR, `${Math.max(0, Math.round(px))}px`);
}

export type AssociationAnnouncementBarCopy = {
  badgeToday: string;
  badgeTomorrow: string;
  badgeSoon: string;
  reservePlace: string;
  dismissAnnouncement: string;
};

export type AssociationAnnouncementBarProps = {
  locale: PublicLocale;
  postId: string;
  title: string;
  state: AssociationEventState;
  daysLeft: number;
  imageUrl: string | null;
  /** Preformatted `weekday, day month · time` (or without time). */
  dateSegment: string;
  reserveHref: string;
  copy: AssociationAnnouncementBarCopy;
};

function readDismissed(): string | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeDismissed(value: string) {
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    /* private browsing / quota */
  }
}

function badgeLabel(
  state: AssociationEventState,
  daysLeft: number,
  copy: AssociationAnnouncementBarCopy,
): string {
  if (state === "today") return copy.badgeToday;
  if (state === "tomorrow") return copy.badgeTomorrow;
  // Never show "NaN dias": without a valid count there is no badge text.
  if (!Number.isFinite(daysLeft)) return "";
  return fillAssociationCopy(copy.badgeSoon, { n: daysLeft });
}

/**
 * Site-wide association event strip above the header.
 * Dismisses with localStorage key `${postId}:${state}` so state changes re-show the bar.
 */
export function AssociationAnnouncementBar({
  postId,
  title,
  state,
  daysLeft,
  imageUrl,
  dateSegment,
  reserveHref,
  copy,
}: AssociationAnnouncementBarProps) {
  const dismissKey = associationAnnouncementDismissKey(postId, state);
  const [visible, setVisible] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVisible(readDismissed() !== dismissKey);
  }, [dismissKey]);

  // Push the fixed header down by the part of the bar still on screen.
  useEffect(() => {
    const el = barRef.current;
    if (!visible || !el) return;
    // Read layout once per frame (never synchronously in an event or during hydration),
    // so the read does not force a reflow.
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setAnnouncementOffset(el.getBoundingClientRect().bottom));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      observer?.disconnect();
      setAnnouncementOffset(0);
    };
  }, [visible]);

  if (!visible) return null;

  const isToday = state === "today";
  const badgeText = badgeLabel(state, daysLeft, copy);

  return (
    <div
      ref={barRef}
      role="region"
      aria-label={title}
      data-testid="association-announcement-bar"
      data-state={state}
      className={
        isToday
          ? "bg-gradient-to-r from-accent-strong to-accent text-white"
          : "bg-accent text-white"
      }
    >
      <div className="mx-auto flex max-w-[1200px] items-center gap-3 px-4 py-2.5 sm:gap-4 sm:px-6">
        {imageUrl ? (
          <MediaImage
            src={imageUrl}
            alt=""
            width={40}
            height={40}
            className="hidden h-10 w-10 shrink-0 rounded-[6px] border border-white/50 object-cover sm:block"
            data-testid="association-announcement-thumb"
          />
        ) : null}

        {badgeText ? (
          <span
            className={
              isToday
                ? "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-accent-strong"
                : "inline-flex shrink-0 items-center rounded-full bg-black/30 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white"
            }
            data-testid="association-announcement-badge"
          >
            {isToday ? (
              <span
                aria-hidden
                className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent motion-reduce:animate-none"
                data-testid="association-announcement-pulse"
              />
            ) : null}
            {badgeText}
          </span>
        ) : null}

        <p className="min-w-0 flex-1 truncate text-sm sm:text-[15px]">
          <span className="font-semibold">{title}</span>
          <span className="hidden font-normal text-white/90 sm:inline" data-testid="association-announcement-date">
            {" · "}
            {dateSegment}
          </span>
        </p>

        <a
          href={reserveHref}
          className={
            isToday
              ? "inline-flex min-h-9 shrink-0 items-center rounded-md bg-white px-3 text-xs font-semibold text-accent-strong sm:min-h-10 sm:px-4 sm:text-sm"
              : "inline-flex min-h-9 shrink-0 items-center rounded-md border border-white px-3 text-xs font-semibold text-white sm:min-h-10 sm:px-4 sm:text-sm"
          }
          data-testid="association-announcement-cta"
          {...(reserveHref.startsWith("http")
            ? { target: "_blank", rel: "noopener noreferrer" }
            : {})}
        >
          {copy.reservePlace}
        </a>

        <button
          type="button"
          onClick={() => {
            writeDismissed(dismissKey);
            setVisible(false);
          }}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-xl leading-none text-white/90 hover:bg-white/10 sm:h-11 sm:w-11"
          aria-label={copy.dismissAnnouncement}
          data-testid="association-announcement-dismiss"
        >
          ×
        </button>
      </div>
    </div>
  );
}
