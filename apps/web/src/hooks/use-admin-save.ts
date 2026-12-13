"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useAdminToast } from "@/components/admin/admin-toast";
import { publishedMessage } from "@/lib/admin-feedback";
import type { SiteTag } from "@/lib/cache-tags";
import { revalidateSite } from "@/lib/revalidate-site";

/** Refresh the public site for these tags. False when it did not go through. */
export async function publishSite(tags: readonly SiteTag[]): Promise<boolean> {
  try {
    const result = await revalidateSite([...tags]);
    return result.ok;
  } catch {
    return false;
  }
}

type RunOptions = {
  /** Data Cache tags of the public content this mutation changes. */
  tags: readonly SiteTag[];
  kind?: "save" | "delete";
  /** Success copy when the site refresh went through. */
  message?: string;
  /**
   * Called when the mutation fails (e.g. to put API messages under their fields).
   * A string it returns replaces the error toast text; undefined keeps the default.
   */
  onError?: (err: unknown) => string | undefined;
};

/**
 * One save flow for every admin form: blocks double submits, runs the API mutation,
 * publishes the public site by tag and shows the toast. The success toast only says
 * "publicadas" when the revalidation succeeded.
 */
export function useAdminSave() {
  const toastApi = useAdminToast();
  const { showError, showSuccess } = toastApi;
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);

  const run = useCallback(
    async (mutation: () => Promise<unknown>, options: RunOptions): Promise<boolean> => {
      if (lock.current) return false;
      lock.current = true;
      setSaving(true);
      try {
        try {
          await mutation();
        } catch (err) {
          const routed = options.onError?.(err);
          showError(routed ?? (err instanceof Error ? err.message : null));
          return false;
        }
        const kind = options.kind ?? "save";
        const published = await publishSite(options.tags);
        showSuccess(publishedMessage(kind, published, options.message), published ? undefined : { link: false });
        return true;
      } finally {
        lock.current = false;
        setSaving(false);
      }
    },
    [showError, showSuccess],
  );

  return useMemo(() => ({ ...toastApi, saving, run }), [toastApi, saving, run]);
}
