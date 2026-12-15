"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Bell, X } from "lucide-react";
import { CLUB_COPY } from "@/lib/i18n/club";
import { localize } from "@/lib/i18n/pack";
import { PUSH_COPY } from "@/lib/i18n/push";
import type { PublicLocale } from "@/lib/locale";
import {
  PUBLIC_PUSH_CHANGE_EVENT,
  publicPushRememberedOn,
  type PublicPushStatus,
  type PublicPushTopic,
} from "@/lib/public-push";
import { cn } from "@/lib/utils";
import { PublicPushSettings } from "./public-push-settings";

/** Topic ticked first when the visitor opens the bell on that page. */
export function topicForPath(pathname: string | null): PublicPushTopic | null {
  if (!pathname) return null;
  if (pathname === "/eventos" || pathname.startsWith("/eventos/")) return "events";
  if (pathname === "/noticias" || pathname.startsWith("/noticias/")) return "news";
  if (pathname === "/associacao" || pathname.startsWith("/associacao/")) return "association";
  return null;
}

type Props = {
  status: PublicPushStatus;
  locale: PublicLocale;
};

/**
 * Header bell: opens the visitor's notification settings (events, news, association nights)
 * in a small panel. The panel only mounts when opened, so a page view asks the API nothing;
 * a dot shows when this browser has them on (remembered locally).
 */
export function PublicPushBell({ status, locale }: Props) {
  const copy = localize(PUSH_COPY.publicPush, locale);
  const pathname = usePathname();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [on, setOn] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sync = () => setOn(publicPushRememberedOn());
    sync();
    window.addEventListener(PUBLIC_PUSH_CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(PUBLIC_PUSH_CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const close = useCallback((returnFocus = true) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    function onPointer(e: PointerEvent) {
      const target = e.target as Node;
      if (panelRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      close(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open, close]);

  // Changing page closes the panel.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  if (!status.enabled) return null;

  return (
    // Phones: the panel spans the header (its positioned ancestor); from sm it hangs under the bell.
    <div className="sm:relative">
      <button
        ref={buttonRef}
        type="button"
        // Same box as the language button next to it: the two read as one group of controls.
        className={cn(
          "relative inline-flex h-11 w-11 items-center justify-center rounded-md border bg-ink/80 text-cream transition-colors hover:border-line-strong hover:bg-panel outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ink",
          open ? "border-accent" : "border-line",
        )}
        aria-label={on ? copy.bellOnLabel : copy.bellLabel}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
        data-testid="public-push-bell"
      >
        <Bell className="h-5 w-5" aria-hidden />
        {on ? (
          <span
            aria-hidden
            className="absolute right-2 top-2 h-2 w-2 rounded-full bg-accent ring-2 ring-ink"
            data-testid="public-push-bell-dot"
          />
        ) : null}
      </button>
      {open ? (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label={copy.title}
          tabIndex={-1}
          className={cn(
            "absolute inset-x-3 top-[calc(100%+0.5rem)] z-40 max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-xl border border-line-strong bg-panel p-5 text-left shadow-2xl outline-none",
            "sm:inset-x-auto sm:right-0 sm:w-[22rem]",
          )}
          data-testid="public-push-panel"
        >
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-display text-3xl tracking-wide text-cream">{copy.title}</h2>
            <button
              type="button"
              className="-mr-2 -mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-cream/80 hover:bg-white/5 hover:text-cream"
              onClick={() => close()}
              aria-label={localize(CLUB_COPY.gallery.close, locale)}
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
          <div className="mt-2">
            <PublicPushSettings
              status={status}
              locale={locale}
              initialTopic={topicForPath(pathname)}
              variant="panel"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
