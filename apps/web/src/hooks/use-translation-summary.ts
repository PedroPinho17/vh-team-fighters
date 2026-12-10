"use client";

import { useCallback, useEffect, useState } from "react";
import {
  fetchTranslationSummary,
  type ContentEntityType,
  type TranslationsSummary,
} from "@/lib/content-translations";

/**
 * Loads per-entity EN/ES/FR glance status once (and on `refresh`) for admin list badges.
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

  return { summary, refresh };
}
