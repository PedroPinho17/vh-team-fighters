"use client";

import { useEffect } from "react";

/**
 * Polls `load` on an interval only while the tab is visible, and refreshes when the tab
 * becomes visible again or the window gains focus.
 */
export function useAdminAutoRefresh(
  load: () => void | Promise<void>,
  { intervalMs = 30_000 }: { intervalMs?: number } = {},
) {
  useEffect(() => {
    if (typeof document === "undefined") return;
    const runIfVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void load();
    };
    const onFocus = () => void load();
    const timer = window.setInterval(runIfVisible, intervalMs);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
    };
  }, [load, intervalMs]);
}