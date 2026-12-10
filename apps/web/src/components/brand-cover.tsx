import { cn } from "@/lib/utils";

type Props = {
  /** Club wordmark line(s) shown on the cover. */
  clubName?: string | null;
  /** Optional small label under the wordmark (e.g. «Clube»). */
  subtitle?: string | null;
  className?: string;
  /** Aspect ratio utility classes; defaults to fill the parent. */
  aspectClassName?: string;
};

/**
 * Branded fallback when a public image is missing: dark reddish wash, display
 * wordmark and a red baseline — never an empty grey block.
 */
export function BrandCover({
  clubName = "VH Team Fighters",
  subtitle,
  className,
  aspectClassName = "absolute inset-0",
}: Props) {
  const name = clubName?.trim() || "VH Team Fighters";
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center bg-gradient-to-br from-accent-soft via-panel to-ink px-4 text-center",
        aspectClassName,
        className,
      )}
      data-testid="brand-cover"
      aria-hidden
    >
      <span className="font-display text-2xl tracking-[0.12em] text-cream sm:text-3xl">{name}</span>
      {subtitle?.trim() ? (
        <span className="mt-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-cream/70">
          {subtitle.trim()}
        </span>
      ) : null}
      <span className="mt-4 h-0.5 w-12 bg-accent" />
    </div>
  );
}
