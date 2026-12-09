"use client";

import { useMemo, useSyncExternalStore } from "react";
import { getFormat, type Formatters } from "@vh/shared";
import { readLocaleFromCookieHeader, type PublicLocale } from "@/lib/locale";

function subscribe(onStoreChange: () => void) {
  if (typeof window === "undefined") return () => undefined;
  // Language switcher refreshes the page after writing vh_locale; storage is a backup.
  window.addEventListener("storage", onStoreChange);
  return () => window.removeEventListener("storage", onStoreChange);
}

function readCookieLocale(): PublicLocale {
  if (typeof document === "undefined") return "pt";
  return readLocaleFromCookieHeader(document.cookie);
}

/**
 * Client-side formatters for the visitor's active language (`vh_locale` cookie).
 * Admin pages that force Portuguese should call `getFormat("pt")` instead.
 */
export function useFormat(): Formatters {
  const lang = useSyncExternalStore(subscribe, readCookieLocale, () => "pt" as PublicLocale);
  return useMemo(() => getFormat(lang), [lang]);
}
