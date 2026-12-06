"use client";

import { useEffect, useRef, type ReactNode } from "react";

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

/**
 * Admin dialog: Escape closes, focus moves to Fechar on open, returns to the
 * previous trigger on unmount. Shared by utilizadores, pagamentos, enrollments, etc.
 */
export function AdminModal({ title, error, onClose, children, size = "md" }: AdminModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    previousFocus.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previousFocus.current?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Fechar diálogo"
        className="absolute inset-0 cursor-default"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative z-10 max-h-[90vh] w-full ${SIZE_CLASS[size]} overflow-y-auto rounded-md border border-line bg-panel p-5 text-cream shadow-xl`}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="font-display text-3xl">{title}</h2>
          <button
            ref={closeRef}
            type="button"
            className="text-sm text-muted hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            onClick={onClose}
          >
            Fechar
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
