"use client";

import { useEffect, useRef } from "react";
import {
  clearAdminFormDraft,
  readAdminFormDraft,
  writeAdminFormDraft,
  type AdminDraftId,
} from "@/lib/admin-form-draft";

type Options<T> = {
  /** Stable screen key, e.g. `"people"` or `"schedule-slot"`. */
  screen: string;
  /** `"new"`, an entity id, or `null` when the modal is closed (no read/write). */
  draftId: AdminDraftId | null;
  /** Current form values to persist while dirty. */
  value: T;
  /** Persist only while the form has unsaved edits. */
  dirty: boolean;
  /** Apply a restored draft once when the modal opens (or editing id changes). */
  onRestore: (draft: T) => void;
};

/**
 * Persists dirty modal form values in `sessionStorage` and restores them when reopening
 * the same create/edit target. Cleared automatically when `dirty` becomes false (save /
 * explicit discard that called `markClean`).
 */
export function useAdminFormDraft<T>({ screen, draftId, value, dirty, onRestore }: Options<T>) {
  const restoredFor = useRef<string | null>(null);
  const onRestoreRef = useRef(onRestore);
  onRestoreRef.current = onRestore;

  useEffect(() => {
    if (!draftId) {
      restoredFor.current = null;
      return;
    }
    const key = `${screen}:${draftId}`;
    if (restoredFor.current === key) return;
    restoredFor.current = key;
    const draft = readAdminFormDraft<T>(screen, draftId);
    if (draft != null) onRestoreRef.current(draft);
  }, [screen, draftId]);

  useEffect(() => {
    if (!draftId) return;
    if (dirty) writeAdminFormDraft(screen, draftId, value);
    else clearAdminFormDraft(screen, draftId);
  }, [screen, draftId, dirty, value]);
}

export { clearAdminFormDraft };
