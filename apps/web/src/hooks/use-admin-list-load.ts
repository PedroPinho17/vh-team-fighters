"use client";

import { useCallback, useState } from "react";

/** Simple loading flag for admin list fetches (skeleton until done). */
export function useListLoading(initial = true) {
  const [loading, setLoading] = useState(initial);

  const runLoad = useCallback(async (fn: () => Promise<void>) => {
    setLoading(true);
    try {
      await fn();
    } finally {
      setLoading(false);
    }
  }, []);

  return { loading, setLoading, runLoad };
}
