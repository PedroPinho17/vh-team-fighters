import Image from "next/image";
import { cn, isConfiguredMediaUrl } from "@/lib/utils";

type Props = {
  src: string | null;
  /** Visible name — used as the image alt text. */
  alt: string;
  sizes: string;
  className?: string;
  priority?: boolean;
};

/**
 * Person portrait frame: always 4:5. Existing (non-4:5) uploads keep the face via
 * object-cover + object-top; new admin crops match this box exactly.
 */
export function PersonPhoto({ src, alt, sizes, className, priority }: Props) {
  return (
    <div className={cn("relative aspect-[4/5] overflow-hidden bg-panel-2", className)}>
      {src ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          unoptimized={!isConfiguredMediaUrl(src)}
          className="object-cover object-top"
        />
      ) : null}
    </div>
  );
}
