"use client";

import { useCallback, useEffect, useState } from "react";
import { SITE_LIMIT_DEFAULTS, type SiteLimitKey } from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";

export type SiteLimits = Record<SiteLimitKey, number>;

/**
 * Stored display limits for backoffice pages (GET /api/admin/site-limits).
 * Starts on the defaults so counters and checks never block while loading or offline.
 */
export function useSiteLimits(enabled = true) {
  const [limits, setLimits] = useState<SiteLimits>({ ...SITE_LIMIT_DEFAULTS });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    adminFetch<SiteLimits>("/api/admin/site-limits")
      .then((row) => {
        if (!cancelled && row) setLimits({ ...SITE_LIMIT_DEFAULTS, ...row });
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  const replace = useCallback((next: Partial<SiteLimits>) => {
    setLimits((prev) => ({ ...prev, ...next }));
  }, []);

  return { limits, loaded, replace };
}
