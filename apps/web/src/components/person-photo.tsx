import Image from "next/image";
import { BrandCover } from "@/components/brand-cover";
import { cn, isConfiguredMediaUrl } from "@/lib/utils";

type Props = {
  src: string | null;
  /** Visible name — used as the image alt text. */
  alt: string;
  sizes: string;
  className?: string;
  /** Extra classes for the Next/Image (object-position, etc.). */
  imageClassName?: string;
  priority?: boolean;
  /** Club name for the branded fallback cover when `src` is missing. */
  clubName?: string | null;
};

/**
 * Person portrait frame: always 4:5. Existing (non-4:5) uploads keep the face via
 * object-cover + object-top; new admin crops match this box exactly.
 */
export function PersonPhoto({
  src,
  alt,
  sizes,
  className,
  imageClassName,
  priority,
  clubName,
}: Props) {
  return (
    <div className={cn("relative aspect-[4/5] overflow-hidden bg-panel-2 md:h-full", className)}>
      {src ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          unoptimized={!isConfiguredMediaUrl(src)}
          className={cn("object-cover object-top", imageClassName)}
        />
      ) : (
        <BrandCover clubName={clubName} subtitle={alt} />
      )}
    </div>
  );
}
