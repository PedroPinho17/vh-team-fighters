import Image from "next/image";
import type { ReactNode } from "react";
import { cn, isConfiguredMediaUrl } from "@/lib/utils";

/** Frame used by /historia and /associacao free-floating hero crests. */
export const HERO_CREST_FRAME_CLASS =
  "relative mx-auto flex w-full max-w-[260px] items-center justify-center md:max-w-[400px]";

export function HeroCrestFrame({
  children,
  testId,
  className,
}: {
  children: ReactNode;
  testId: string;
  className?: string;
}) {
  return (
    <div className={cn(HERO_CREST_FRAME_CLASS, className)} data-testid={testId}>
      {children}
    </div>
  );
}

type HeroCrestProps = {
  src: string;
  alt: string;
  crestTestId: string;
  logoTestId: string;
  /**
   * Blends solid black JPG backgrounds into the dark page (`bg-ink`).
   * Transparent PNG/WebP stay visually unchanged.
   */
  blendLighten?: boolean;
};

/**
 * Free-floating hero crest (no card/border/gradient) — same size/placement as História.
 */
export function HeroCrest({
  src,
  alt,
  crestTestId,
  logoTestId,
  blendLighten = false,
}: HeroCrestProps) {
  return (
    <HeroCrestFrame testId={crestTestId}>
      <Image
        src={src}
        alt={alt}
        width={400}
        height={400}
        sizes="(max-width: 768px) 260px, 400px"
        // Always a page hero (above the fold, usually the LCP): fetch it first.
        priority
        fetchPriority="high"
        className={cn("h-auto w-full object-contain", blendLighten && "mix-blend-lighten")}
        unoptimized={!isConfiguredMediaUrl(src)}
        data-testid={logoTestId}
      />
    </HeroCrestFrame>
  );
}
