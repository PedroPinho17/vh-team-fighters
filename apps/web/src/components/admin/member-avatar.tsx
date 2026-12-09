"use client";

import { useState } from "react";
import { cn, mediaUrl } from "@/lib/utils";

/** Up to two initials («Ana Maria Silva» → «AS»), for people without a photo. */
export function memberInitials(fullName: string): string {
  const words = fullName
    .trim()
    .split(/\s+/)
    .filter((w) => /\p{L}/u.test(w));
  if (!words.length) return "?";
  const first = words[0][0] ?? "";
  const last = words.length > 1 ? (words[words.length - 1][0] ?? "") : "";
  return `${first}${last}`.toLocaleUpperCase("pt-PT");
}

const SIZE: Record<40 | 96, string> = {
  40: "h-10 w-10 text-sm",
  96: "h-24 w-24 text-2xl",
};

/**
 * Athlete photo: fixed square (no layout shift), lazy loaded, cropped to fill. Without a
 * photo (or when it fails to load) shows the initials on a neutral background.
 */
export function MemberAvatar({
  fullName,
  photoKey,
  size = 40,
  className,
}: {
  fullName: string;
  photoKey?: string | null;
  size?: 40 | 96;
  className?: string;
}) {
  const src = mediaUrl(photoKey);
  const [failed, setFailed] = useState<string | null>(null);
  const box = cn("shrink-0 rounded-md border border-line", SIZE[size], className);

  if (src && failed !== src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={`Fotografia de ${fullName}`}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        className={cn(box, "bg-panel-2 object-cover object-top")}
        onError={() => setFailed(src)}
      />
    );
  }
  return (
    <span
      aria-hidden
      data-avatar-fallback
      className={cn(
        box,
        "inline-flex select-none items-center justify-center bg-accent/25 font-semibold text-cream",
      )}
    >
      {memberInitials(fullName)}
    </span>
  );
}
