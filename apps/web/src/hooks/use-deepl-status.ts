"use client";

import { useEffect, useState } from "react";
import { fetchDeeplStatus } from "@/lib/content-translations";

/**
 * DeepL configured flag, fetched once per mount so list/modals do not spam deepl-status.
 */
export function useDeeplStatus(enabled = true): { deeplConfigured: boolean; loaded: boolean } {
  const [deeplConfigured, setDeeplConfigured] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setDeeplConfigured(false);
      setLoaded(true);
      return;
    }
    let cancelled = false;
    void fetchDeeplStatus()
      .then((status) => {
        if (!cancelled) setDeeplConfigured(status.configured);
      })
      .catch(() => {
        if (!cancelled) setDeeplConfigured(false);
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return { deeplConfigured, loaded };
}
