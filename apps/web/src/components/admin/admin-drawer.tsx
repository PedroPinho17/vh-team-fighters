"use client";

import { useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useDialogFocus } from "@/hooks/use-dialog-focus";

type AdminDrawerProps = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Buttons pinned to the bottom of the drawer (always visible). */
  footer?: ReactNode;
  /**
   * False while a dialog is open on top of the drawer: that dialog then owns Escape
   * and Tab, and closing it returns focus here.
   */
  active?: boolean;
};

/**
 * Detail panel on the right (max-w-md) from sm up; full-screen sheet on phones.
 * Header (title + Fechar) and footer stay put, the body scrolls. Same focus rules as
 * AdminModal: first control focused, Tab kept inside, Escape closes, focus restored.
 */
export function AdminDrawer({ title, onClose, children, footer, active = true }: AdminDrawerProps) {
  const panelRef = useRef<HTMLElement>(null);
  const titleId = useId();
  const onCloseRef = useDialogFocus(panelRef, onClose, {
    active,
    // A detail panel opens to read: start on the first control after the close button.
    initialFocus: (root) =>
      root.querySelector<HTMLElement>("[data-autofocus]") ??
      root.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]') ??
      root.querySelector<HTMLElement>('[aria-label="Fechar"]'),
  });

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/50">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Fechar painel"
        className="absolute inset-0 cursor-default"
        onClick={() => onCloseRef.current()}
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 flex h-dvh w-full flex-col border-line bg-panel text-cream shadow-xl sm:max-w-md sm:border-l"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line pb-2 pl-safe pr-safe-tight pt-safe sm:px-4 sm:py-3">
          <h2 id={titleId} className="min-w-0 break-words font-display text-2xl leading-tight">
            {title}
          </h2>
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
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-safe py-4 text-sm sm:px-4">
          {children}
        </div>
        {footer ? (
          <div className="flex shrink-0 flex-wrap gap-2 border-t border-line bg-panel px-safe pb-safe-tight pt-3 sm:px-4 sm:pb-3 [&>*]:min-w-fit [&>*]:flex-1">
            {footer}
          </div>
        ) : null}
      </aside>
    </div>
  );
}
