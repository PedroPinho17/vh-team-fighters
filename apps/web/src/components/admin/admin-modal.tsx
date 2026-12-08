"use client";

import { useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useDialogFocus } from "@/hooks/use-dialog-focus";

export type AdminModalSize = "sm" | "md" | "lg" | "xl";

type AdminModalProps = {
  title: string;
  /** Short line under the title, announced as the dialog description (aria-describedby). */
  description?: ReactNode;
  error?: string;
  onClose: () => void;
  children: ReactNode;
  /**
   * Width from sm up: sm ~420px (short notices), md ~560px (confirmations, 1–2 fields),
   * lg ~720px (forms), xl ~920px (multi-step flows such as «Enviar notificação»).
   */
  size?: AdminModalSize;
};

/** Max width per size (from the sm breakpoint; phones are always full screen). */
export const MODAL_SIZE_CLASS: Record<AdminModalSize, string> = {
  sm: "sm:max-w-[420px]",
  md: "sm:max-w-[560px]",
  lg: "sm:max-w-[720px]",
  xl: "sm:max-w-[920px]",
};

/**
 * Admin dialog: mounts only while open. Escape closes; Tab stays inside; initial
 * focus is the first field (not Fechar); focus returns to the opener on close.
 *
 * Phones (< 640px): full-screen sheet with safe-area padding; header fixed at the top,
 * body scrolls, <ModalActions> pinned at the bottom.
 * From sm up: centred box of the chosen size, at most 85% of the screen height. The body
 * scrolls inside (never a fixed height) and long words wrap instead of being clipped.
 */
export function AdminModal({
  title,
  description,
  error,
  onClose,
  children,
  size = "md",
}: AdminModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const onCloseRef = useDialogFocus(dialogRef, onClose);

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/60 sm:items-center sm:p-4">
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
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        data-size={size}
        className={cn(
          "relative z-10 flex h-dvh w-full min-w-0 flex-col bg-panel text-cream shadow-xl",
          "sm:h-auto sm:max-h-[85dvh] sm:rounded-md sm:border sm:border-line",
          MODAL_SIZE_CLASS[size],
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line pb-2 pl-safe pr-safe-tight pt-safe sm:border-b-0 sm:px-5 sm:pb-0 sm:pt-4">
          <div className="min-w-0 pt-1">
            <h2 id={titleId} className="break-words font-display text-2xl leading-tight sm:text-3xl">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="mt-1 break-words text-sm text-muted">
                {description}
              </p>
            ) : null}
          </div>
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
        <div
          data-modal-body
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-safe pb-safe pt-4 [overflow-wrap:anywhere] sm:px-5 sm:pb-5"
        >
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
    </div>
  );
}

/**
 * Form buttons of a dialog: pinned to the bottom of the scrolling body so the main
 * action is always reachable (also with the on-screen keyboard open). Full-width
 * buttons on phones, right-aligned from sm up.
 */
export function ModalActions({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      data-modal-actions
      className={cn(
        "sticky bottom-0 z-10 mx-bleed-safe mb-bleed-safe mt-4 flex flex-wrap-reverse gap-2 border-t border-line bg-panel px-safe pb-safe-tight pt-3",
        "sm:-mx-5 sm:-mb-5 sm:justify-end sm:px-5 sm:pb-4",
        "[&>*]:min-w-fit [&>*]:flex-1 sm:[&>*]:flex-none",
        className,
      )}
    >
      {children}
    </div>
  );
}
