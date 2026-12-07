"use client";

import { useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useDialogFocus } from "@/hooks/use-dialog-focus";

export const ADMIN_MOBILE_NAV_ID = "admin-drawer";

type AdminMobileNavProps = {
  onClose: () => void;
  /** Brand block shown next to the close button. */
  brand: ReactNode;
  children: ReactNode;
};

/**
 * Off-canvas backoffice menu under lg (mounted only while open). Focus goes to
 * "Fechar menu", Tab stays inside, Escape or a tap outside closes it, the page does
 * not scroll behind it and focus returns to the menu button.
 */
export function AdminMobileNav({ onClose, brand, children }: AdminMobileNavProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useDialogFocus(panelRef, onClose, {
    initialFocus: (root) => root.querySelector<HTMLElement>("[data-nav-close]"),
  });

  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="presentation">
      <button
        type="button"
        aria-label="Fechar menu"
        tabIndex={-1}
        className="absolute inset-0 bg-black/60"
        onClick={() => onCloseRef.current()}
      />
      <div
        ref={panelRef}
        id={ADMIN_MOBILE_NAV_ID}
        role="dialog"
        aria-modal="true"
        aria-label="Menu do backoffice"
        className="absolute inset-y-0 left-0 flex w-[min(20rem,86vw)] flex-col border-r border-line bg-panel pb-safe-tight pl-[env(safe-area-inset-left)] pt-[env(safe-area-inset-top)] shadow-xl shadow-black/50"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-4">
          {brand}
          <button
            data-nav-close
            type="button"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-cream hover:bg-white/5"
            aria-label="Fechar menu"
            onClick={() => onCloseRef.current()}
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
