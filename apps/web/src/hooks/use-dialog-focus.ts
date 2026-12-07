"use client";

import { useEffect, useRef, type RefObject } from "react";
import { getFocusableElements, getNextFocus } from "@/lib/focus-trap";

function isFormField(el: HTMLElement): boolean {
  const tag = el.tagName;
  return tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || el.isContentEditable;
}

/** Dialogs are mounted only while open — skip layout visibility (jsdom has no boxes). */
const alwaysVisible = () => true;

/** First autofocus marker, else first form field, else first tabbable control (not the header close). */
export function initialFocusTarget(root: HTMLElement): HTMLElement | null {
  const marked = root.querySelector<HTMLElement>("[data-autofocus], [autofocus]");
  if (marked) return marked;
  const focusable = getFocusableElements<HTMLElement>([root], alwaysVisible);
  return (
    focusable.find(isFormField) ??
    focusable.find((el) => el.getAttribute("aria-label") !== "Fechar") ??
    focusable[0] ??
    null
  );
}

let scrollLocks = 0;
let savedOverflow = "";

/** Lock page scroll behind a dialog; nested dialogs share one lock. */
export function lockBodyScroll(): () => void {
  if (typeof document === "undefined") return () => undefined;
  if (scrollLocks === 0) {
    savedOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  scrollLocks += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    scrollLocks -= 1;
    if (scrollLocks === 0) document.body.style.overflow = savedOverflow;
  };
}

/**
 * Modal focus handling shared by AdminModal and AdminDrawer: initial focus on the first
 * field (not Fechar), Tab kept inside, Escape closes, focus back to the opener on close,
 * page scroll locked. Mount-once: onClose and `active` are read from refs so parent
 * re-renders (typing) never re-run focus. `active: false` hands the keyboard to a dialog
 * opened on top (e.g. a modal over the member drawer).
 */
export function useDialogFocus(
  dialogRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  options: { active?: boolean; initialFocus?: (root: HTMLElement) => HTMLElement | null } = {},
) {
  const onCloseRef = useRef(onClose);
  const activeRef = useRef(options.active ?? true);
  const initialRef = useRef(options.initialFocus ?? initialFocusTarget);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    activeRef.current = options.active ?? true;
  }, [options.active]);

  useEffect(() => {
    previousFocus.current = document.activeElement as HTMLElement | null;
    const release = lockBodyScroll();
    // Defer so children (inputs) are in the DOM before we pick the target.
    const frame = requestAnimationFrame(() => {
      const root = dialogRef.current;
      if (!root) return;
      initialRef.current(root)?.focus();
    });

    function onKey(e: KeyboardEvent) {
      if (!activeRef.current) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;
      const focusable = getFocusableElements<HTMLElement>([dialogRef.current], alwaysVisible);
      const next = getNextFocus(focusable, document.activeElement as HTMLElement | null, e.shiftKey);
      if (next) {
        e.preventDefault();
        next.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
      release();
      previousFocus.current?.focus?.();
    };
  }, [dialogRef]);

  return onCloseRef;
}
