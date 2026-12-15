"use client";

import { PUBLIC_LOCALES_NON_PT } from "@vh/shared";
import { cn } from "@/lib/utils";
import {
  localeSummaryLabel,
  type EntityTranslationSummary,
  type LocaleSummaryStatus,
} from "@/lib/content-translations";

const PILL_BASE =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm border px-2 text-[11px] font-semibold uppercase tracking-wide md:pointer-fine:min-h-0 md:min-w-0 md:py-0.5";

function pillClass(status: LocaleSummaryStatus): string {
  switch (status) {
    case "complete":
      return `${PILL_BASE} border-emerald-400/40 bg-emerald-500/10 text-emerald-100`;
    case "stale":
      return `${PILL_BASE} border-amber-400/40 bg-amber-500/10 text-amber-100`;
    case "missing":
      return `${PILL_BASE} border-line-strong bg-panel-2 text-muted`;
    default:
      return `${PILL_BASE} border-transparent bg-transparent text-muted/50`;
  }
}

/**
 * Where the pills sit next to the row text:
 * - `below` (default): on their own line under a title paragraph, with a small top gap.
 * - `inline`: right after inline text (e.g. «título · data»): a left gap from `sm`; on narrow
 *   screens they move to their own line with a small top gap instead of touching the text.
 * - `bare`: no spacing of their own, for a parent that already spaces its children (flex gap).
 */
export type TranslationBadgesPlacement = "below" | "inline" | "bare";

export const TRANSLATION_BADGES_PLACEMENT_CLASS: Record<TranslationBadgesPlacement, string> = {
  below: "mt-1 flex w-fit",
  inline: "mt-1 flex w-fit sm:mt-0 sm:ml-2 sm:inline-flex sm:align-middle",
  bare: "",
};

export type TranslationStatusBadgesProps = {
  summary: EntityTranslationSummary | null | undefined;
  /** Opens the item's edit modal scrolled to Traduções (caller stops row double-click). */
  onClick?: () => void;
  /** Spacing from the row text; see TranslationBadgesPlacement. */
  placement?: TranslationBadgesPlacement;
  className?: string;
};

/**
 * Compact EN / ES / FR pills for admin list rows. Hidden when there is no summary or every
 * locale is empty (no Portuguese text to translate).
 */
export function TranslationStatusBadges({
  summary,
  onClick,
  placement = "below",
  className,
}: TranslationStatusBadgesProps) {
  const spacing = TRANSLATION_BADGES_PLACEMENT_CLASS[placement];
  if (!summary) return null;
  if (summary.en === "empty" && summary.es === "empty" && summary.fr === "empty") {
    return null;
  }

  const label = PUBLIC_LOCALES_NON_PT.map(
    (code) => `${code.toUpperCase()}: ${localeSummaryLabel(summary[code])}`,
  ).join("; ");

  const pills = (
    <span
      className={cn("inline-flex flex-wrap items-center gap-1", !onClick && spacing, className)}
      aria-label={label}
    >
      {PUBLIC_LOCALES_NON_PT.map((code) => {
        const status = summary[code];
        if (status === "empty") return null;
        const title = `${code.toUpperCase()}: ${localeSummaryLabel(status)}`;
        return (
          <span key={code} className={pillClass(status)} title={title}>
            {code.toUpperCase()}
          </span>
        );
      })}
    </span>
  );

  if (!onClick) return pills;

  return (
    <span
      role="button"
      tabIndex={0}
      className={cn(
        "inline-block rounded-sm text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        spacing,
      )}
      aria-label={`Abrir traduções. ${label}`}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        e.stopPropagation();
        onClick();
      }}
    >
      {pills}
    </span>
  );
}
