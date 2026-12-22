"use client";

import Image from "next/image";
import { cn, isConfiguredMediaUrl } from "@/lib/utils";
import { useBrand } from "@/components/brand-provider";

type Props = {
  /** Club wordmark line(s) shown on the cover. */
  clubName?: string | null;
  /** Optional small label under the wordmark (e.g. «Clube»). */
  subtitle?: string | null;
  className?: string;
  /** Aspect ratio utility classes; defaults to fill the parent. */
  aspectClassName?: string;
  /**
   * When set, replaces the wordmark with a centered logo (object-contain).
   * Only /associacao hero passes this; other callers keep the wordmark.
   */
  imageSrc?: string | null;
  /** Required for accessibility when `imageSrc` is set. */
  imageAlt?: string;
};

/**
 * Branded fallback when a public image is missing: dark reddish wash, display
 * wordmark and a red baseline — never an empty grey block.
 * Optional `imageSrc` shows a logo instead of the wordmark (same wash).
 */
export function BrandCover({
  clubName,
  subtitle,
  className,
  aspectClassName = "absolute inset-0",
  imageSrc,
  imageAlt = "",
}: Props) {
  const brand = useBrand();
  const name = clubName?.trim() || brand.clubName;
  const logo = imageSrc?.trim() || null;

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center bg-gradient-to-br from-accent-soft via-panel to-ink px-4 text-center",
        aspectClassName,
        className,
      )}
      data-testid="brand-cover"
      aria-hidden={logo ? undefined : true}
    >
      {logo ? (
        <div className="relative h-[65%] w-[65%]" data-testid="brand-cover-logo">
          <Image
            src={logo}
            alt={imageAlt}
            fill
            sizes="(max-width: 768px) 40vw, 280px"
            className="object-contain"
            unoptimized={!isConfiguredMediaUrl(logo)}
          />
        </div>
      ) : (
        <>
          <span className="font-display text-2xl tracking-[0.12em] text-cream sm:text-3xl">{name}</span>
          {subtitle?.trim() ? (
            <span className="mt-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-cream/70">
              {subtitle.trim()}
            </span>
          ) : null}
          <span className="mt-4 h-0.5 w-12 bg-accent" />
        </>
      )}
    </div>
  );
}
