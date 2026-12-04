"use client";

import { useCallback, useEffect, useState, type RefObject } from "react";
import { formSnapshot, serializeFormData, shouldWarnBeforeLeave } from "@/lib/admin-feedback";

/**
 * Adds the browser leave / refresh warning while `dirty && !saving`.
 * Returns the cleanup (removes the listener), or null when nothing was added.
 */
export function bindBeforeUnload(
  target: Pick<EventTarget, "addEventListener" | "removeEventListener">,
  dirty: boolean,
  saving: boolean,
): (() => void) | null {
  if (!shouldWarnBeforeLeave(dirty, saving)) return null;
  function onBeforeUnload(event: Event) {
    event.preventDefault();
    // Legacy browsers only show the prompt when returnValue is set.
    (event as BeforeUnloadEvent).returnValue = "";
  }
  target.addEventListener("beforeunload", onBeforeUnload);
  return () => target.removeEventListener("beforeunload", onBeforeUnload);
}

/** Browser leave / refresh warning while the admin form has unsaved edits. */
export function useUnsavedChangesWarning(dirty: boolean, saving = false) {
  useEffect(() => bindBeforeUnload(window, dirty, saving) ?? undefined, [dirty, saving]);
}

/**
 * Dirty state for controlled forms: compares the current values with a saved baseline.
 * Call `markClean(values)` with the exact values the form now shows (after load, edit
 * start, reset or a successful save).
 */
export function useDirtyState(current: unknown) {
  const currentText = formSnapshot(current);
  const [baseline, setBaseline] = useState(currentText);
  const markClean = useCallback((next: unknown) => setBaseline(formSnapshot(next)), []);
  return { dirty: currentText !== baseline, markClean };
}

/**
 * Dirty state for uncontrolled forms (inputs with defaultValue, read with FormData) plus
 * any controlled side state (`extra`). The baseline is taken from the DOM whenever
 * `resetKey` changes, i.e. after load and after each save (the form remounts by key).
 */
export function useFormElementDirty(
  formRef: RefObject<HTMLFormElement | null>,
  extra: unknown,
  resetKey: string | number,
) {
  const extraText = formSnapshot(extra);
  const [baseline, setBaseline] = useState<string | null>(null);
  const [current, setCurrent] = useState<string | null>(null);

  const read = useCallback(() => {
    const form = formRef.current;
    const fields = form ? serializeFormData(new FormData(form).entries()) : "";
    return `${fields}|${extraText}`;
  }, [formRef, extraText]);

  // Controlled side state changed (hours, links): refresh the current snapshot.
  useEffect(() => {
    setCurrent(read());
  }, [read]);

  // New data in the form: this is the clean state.
  useEffect(() => {
    const snapshot = read();
    setBaseline(snapshot);
    setCurrent(snapshot);
    // Only when the form is (re)loaded, not on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  const onFormInput = useCallback(() => setCurrent(read()), [read]);

  return { dirty: baseline !== null && current !== baseline, onFormInput };
}
