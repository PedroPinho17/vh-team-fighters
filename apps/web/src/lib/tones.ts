/**
 * Semantic status tints for the dark UI. Each pairs a 10–15% tinted fill with a light
 * text shade that stays above WCAG AA (4.5:1) on the panel and ink surfaces.
 */
export type Tone = "success" | "warning" | "danger" | "neutral" | "info";

export const TONE_CLASS: Record<Tone, string> = {
  success: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
  warning: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  danger: "border-red-400/40 bg-red-500/15 text-red-200",
  neutral: "border-slate-400/30 bg-slate-400/10 text-slate-200",
  info: "border-sky-400/30 bg-sky-400/10 text-sky-200",
};

/** Badge base: compact, readable, no wrap. */
export const BADGE_CLASS =
  "inline-flex items-center whitespace-nowrap rounded border px-2 py-0.5 text-xs font-medium";

/** Paid / Active → success, Pending / Paused / Partial → warning, Waived / Left → neutral. */
export function chargeStatusTone(status: string, isOverdue = false): Tone {
  if (isOverdue && (status === "PENDING" || status === "PARTIAL")) return "danger";
  switch (status) {
    case "PAID":
      return "success";
    case "PENDING":
    case "PARTIAL":
      return "warning";
    default:
      return "neutral";
  }
}

export function memberStatusTone(status: string): Tone {
  if (status === "ACTIVE") return "success";
  if (status === "PAUSED") return "warning";
  return "neutral";
}
