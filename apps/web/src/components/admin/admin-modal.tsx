"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { getFocusableElements, getNextFocus } from "@/lib/focus-trap";

type AdminModalProps = {
  title: string;
  error?: string;
  onClose: () => void;
  children: ReactNode;
  /** Wider dialogs (billing forms). Default max-w-md. */
  size?: "md" | "lg" | "xl";
};

const SIZE_CLASS = {
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-2xl",
} as const;

function isFormField(el: HTMLElement): boolean {
  const tag = el.tagName;
  return tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || el.isContentEditable;
}

/** Dialog is mounted only while open — skip layout visibility (jsdom has no boxes). */
const alwaysVisible = () => true;

/** First autofocus marker, else first form field, else first tabbable control (not the header close). */
function initialFocusTarget(root: HTMLElement): HTMLElement | null {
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

/**
 * Admin dialog: mounts only while open. Escape closes; Tab stays inside; initial
 * focus is the first field (not Fechar). onClose is read from a ref so parent
 * re-renders (e.g. typing) do not re-run focus.
 */
export function AdminModal({ title, error, onClose, children, size = "md" }: AdminModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    previousFocus.current = document.activeElement as HTMLElement | null;
    // Defer so children (inputs) are in the DOM before we pick the target.
    const frame = requestAnimationFrame(() => {
      const root = dialogRef.current;
      if (!root) return;
      initialFocusTarget(root)?.focus();
    });

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;
      const focusable = getFocusableElements<HTMLElement>([dialogRef.current], alwaysVisible);
      const next = getNextFocus(
        focusable,
        document.activeElement as HTMLElement | null,
        e.shiftKey,
      );
      if (next) {
        e.preventDefault();
        next.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
      previousFocus.current?.focus?.();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Fechar diálogo"
        className="absolute inset-0 cursor-default"
        onClick={() => onCloseRef.current()}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative z-10 max-h-[90vh] w-full ${SIZE_CLASS[size]} overflow-y-auto rounded-md border border-line bg-panel p-5 text-cream shadow-xl`}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="font-display text-3xl">{title}</h2>
          <button
            type="button"
            aria-label="Fechar"
            title="Fechar"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted hover:bg-white/5 hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            onClick={() => onCloseRef.current()}
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        {error ? (
          <p
            role="alert"
            className="mb-3 rounded-md border border-red-400/40 bg-red-500/10 p-2 text-sm text-red-300"
          >
            {error}
          </p>
        ) : null}
        {children}
      </div>
    </div>
  );
}
