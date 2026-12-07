"use client";

import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

type AdminFiltersProps = {
  /** Always visible (usually the search field). */
  primary?: ReactNode;
  /** The other filters: folded behind "Filtros" on phones, always shown from md up. */
  children: ReactNode;
  /** How many of the folded filters are set; shown on the button so nothing is hidden by surprise. */
  activeCount?: number;
  /** Grid columns and spacing of the panel (e.g. "md:grid-cols-2 lg:grid-cols-4"). */
  className?: string;
  label?: string;
};

/**
 * Filter panel of an admin list. From md up every field is visible in one grid; on
 * phones only `primary` shows and the rest opens with the "Filtros" button.
 */
export function AdminFilters({
  primary,
  children,
  activeCount = 0,
  className,
  label = "Filtros",
}: AdminFiltersProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div
      role="group"
      aria-label={label}
      className={cn("grid gap-3 rounded-md border border-line bg-panel p-4", className)}
    >
      {primary}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="flex h-11 items-center justify-between gap-3 rounded-md border border-line-strong px-3 text-sm font-semibold text-cream hover:bg-white/5 md:hidden"
      >
        <span>
          {label}
          {activeCount > 0 && (
            <span className="ml-2 font-normal text-muted">
              ({activeCount} {activeCount === 1 ? "ativo" : "ativos"})
            </span>
          )}
        </span>
        <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      <div id={panelId} data-open={open || undefined} className={cn("contents", !open && "max-md:hidden")}>
        {children}
      </div>
    </div>
  );
}
