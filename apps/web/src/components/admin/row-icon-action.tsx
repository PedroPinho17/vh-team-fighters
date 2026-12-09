"use client";

import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type RowIconActionProps = {
  /** Accessible name and visible tooltip, e.g. «Enviar notificação». */
  label: string;
  icon: ReactNode;
  onClick: () => void;
  /**
   * Why the action cannot be used. The button stays focusable (aria-disabled, not disabled)
   * so keyboard and screen-reader users still get the explanation.
   */
  disabledReason?: string | null;
  className?: string;
};

/**
 * Icon button for a table row with a tooltip that shows on hover and on keyboard focus
 * (the native `title` never shows on focus or touch). The tooltip opens to the left, so it
 * stays inside the scrolling table even in the pinned actions column. In the mobile cards
 * the label is written out next to the icon.
 */
export function RowIconAction({ label, icon, onClick, disabledReason, className }: RowIconActionProps) {
  const tipId = useId();
  const disabled = Boolean(disabledReason);
  const tip = disabled ? `${label}: ${disabledReason}` : label;
  return (
    <span className={cn("group/tip relative flex flex-col md:inline-flex md:flex-row", className)}>
      <button
        type="button"
        aria-label={label}
        aria-describedby={disabled ? tipId : undefined}
        aria-disabled={disabled || undefined}
        onClick={() => {
          if (!disabled) onClick();
        }}
        className={cn(
          "inline-flex h-11 w-full items-center justify-center gap-2 rounded-md border border-line-strong px-3 text-sm font-semibold text-cream transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ink md:w-11 md:px-0 md:pointer-fine:h-9 md:pointer-fine:w-9",
          disabled ? "cursor-not-allowed opacity-50" : "hover:bg-white/5",
        )}
      >
        <span aria-hidden className="inline-flex">
          {icon}
        </span>
        <span aria-hidden className="md:hidden">
          {label}
        </span>
      </button>
      <span
        id={tipId}
        role="tooltip"
        className="pointer-events-none absolute right-full top-1/2 z-20 mr-2 hidden w-max max-w-[16rem] -translate-y-1/2 rounded-md border border-line-strong bg-ink px-2.5 py-1.5 text-left text-xs font-normal leading-snug text-cream shadow-lg shadow-black/40 md:group-hover/tip:block md:group-focus-within/tip:block"
      >
        {tip}
      </span>
      {disabled && (
        <span aria-hidden className="mt-1 block w-full text-xs text-muted md:hidden">
          {disabledReason}
        </span>
      )}
    </span>
  );
}
