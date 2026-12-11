"use client";

import { useCallback, useEffect, useState } from "react";
import {
  fetchTranslationSummary,
  TRANSLATIONS_CHANGED_EVENT,
  type ContentEntityType,
  type TranslationsSummary,
} from "@/lib/content-translations";

/**
 * Loads per-entity EN/ES/FR glance status once (and on `refresh`) for admin list badges.
 * Also reloads when any translation is saved, generated, reset or deleted on the page
 * (TRANSLATIONS_CHANGED_EVENT), so badges update without reloading the browser.
 * Call only when the session has `sistema.traducoes` so list loads never hit 403.
 */
export function useTranslationSummary(entityType: ContentEntityType, enabled: boolean) {
  const [summary, setSummary] = useState<TranslationsSummary | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setSummary(null);
      return;
    }
    try {
      setSummary(await fetchTranslationSummary(entityType));
    } catch {
      setSummary(null);
    }
  }, [enabled, entityType]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!enabled) return;
    const onChanged = () => void refresh();
    window.addEventListener(TRANSLATIONS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(TRANSLATIONS_CHANGED_EVENT, onChanged);
  }, [enabled, refresh]);

  return { summary, refresh };
}
