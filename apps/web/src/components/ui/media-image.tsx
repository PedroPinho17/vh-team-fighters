import Image, { type ImageProps } from "next/image";
import { PRIVATE_MEDIA_PATH } from "@/lib/image-local-patterns";
import { isConfiguredMediaUrl } from "@/lib/utils";

/**
 * True when next/image may resize `src` through /_next/image: media on the configured host
 * (or the dev /media proxy), and local files without a query string (public/). Anything
 * else — other hosts, data:/blob: URLs, private media that needs the session cookie — is
 * passed through untouched, as a plain <img> would.
 */
export function isOptimizableImage(src: string): boolean {
  if (isConfiguredMediaUrl(src)) return true;
  return (
    src.startsWith("/") &&
    !src.startsWith("//") &&
    !src.includes("?") &&
    !src.startsWith(`${PRIVATE_MEDIA_PATH}/`)
  );
}

type Props = Omit<ImageProps, "src" | "unoptimized"> & { src: string };

/** next/image for CMS media: resized and re-encoded when the source allows it. */
export function MediaImage({ src, alt, ...rest }: Props) {
  return <Image src={src} alt={alt} unoptimized={!isOptimizableImage(src)} {...rest} />;
}
