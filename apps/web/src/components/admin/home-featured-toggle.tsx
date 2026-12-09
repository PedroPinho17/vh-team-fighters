"use client";

import { cn } from "@/lib/utils";

type Props = {
  /** Item name, for the accessible label («Mostrar Boxe na página inicial»). */
  name: string;
  featured: boolean;
  disabled?: boolean;
  /** Why it is disabled (shown as a tooltip and read by screen readers). */
  disabledReason?: string;
  onToggle: (next: boolean) => void;
};

/**
 * «Página inicial» switch for a backoffice list row. A real toggle button (aria-pressed),
 * 44 px tall on touch screens, with a visible on/off state that does not rely on colour only.
 */
export function HomeFeaturedToggle({ name, featured, disabled, disabledReason, onToggle }: Props) {
  return (
    <button
      type="button"
      aria-pressed={featured}
      aria-label={`Mostrar ${name} na página inicial`}
      title={disabled ? disabledReason : undefined}
      disabled={disabled}
      onClick={() => onToggle(!featured)}
      className={cn(
        "inline-flex h-11 items-center gap-2 rounded-md border px-3 text-sm font-semibold transition-colors sm:pointer-fine:h-9",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ink",
        "disabled:cursor-not-allowed disabled:opacity-50",
        featured
          ? "border-accent bg-accent/15 text-cream hover:bg-accent/25"
          : "border-line-strong bg-transparent text-cream/85 hover:bg-white/5",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "relative h-4 w-7 shrink-0 rounded-full border transition-colors",
          featured ? "border-accent bg-accent" : "border-line-strong bg-panel-2",
        )}
      >
        <span
          className={cn(
            "absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-cream transition-[left]",
            featured ? "left-[0.9rem]" : "left-0.5",
          )}
        />
      </span>
      Página inicial
    </button>
  );
}
