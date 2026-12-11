"use client";

import { useEffect, useRef } from "react";

export type AdminEditQueryOptions = {
  /** Query key: `edit` for most lists, `page` for /admin/paginas, `album` for gallery albums. */
  param?: "edit" | "page" | "album";
  /** Open the matching item (modal or page select). */
  onOpen: (id: string, focusTranslations: boolean) => void;
  /** When false, the effect is idle (e.g. list still loading). */
  ready?: boolean;
};

/**
 * Reads `?edit=` / `?page=` (+ optional `focus=translations`) once on the client, opens the
 * item, then strips the query so a refresh does not reopen the modal.
 * Uses `window.location` (no `useSearchParams`) so the page stays statically renderable.
 */
export function useAdminEditQuery({
  param = "edit",
  onOpen,
  ready = true,
}: AdminEditQueryOptions) {
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;
  const handled = useRef(false);

  useEffect(() => {
    if (!ready || handled.current || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const id = url.searchParams.get(param)?.trim() || null;
    if (!id) return;
    handled.current = true;
    const focusTranslations = url.searchParams.get("focus") === "translations";
    onOpenRef.current(id, focusTranslations);
    url.searchParams.delete(param);
    url.searchParams.delete("focus");
    const qs = url.searchParams.toString();
    window.history.replaceState(null, "", qs ? `${url.pathname}?${qs}` : url.pathname);
  }, [ready, param]);
}

/** Scroll the Traduções panel into view after the modal/form paints. */
export function scrollToTranslationsSection() {
  requestAnimationFrame(() => {
    document.getElementById("traducoes")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}
