import { useId } from "react";
import type { PublicLocale } from "@/lib/locale";
import { cn } from "@/lib/utils";

/**
 * Small inline SVG flags for the language selector: no emoji (Windows shows
 * letters instead) and no external requests. Decorative, so hidden from
 * assistive tech; the language name is always shown next to them.
 */
export function LanguageFlag({ locale, className }: { locale: PublicLocale; className?: string }) {
  const uid = useId().replace(/:/g, "");
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      data-flag={locale}
      viewBox="0 0 30 20"
      preserveAspectRatio="xMidYMid slice"
      className={cn("h-3.5 w-5 shrink-0 rounded-[2px] ring-1 ring-white/20", className)}
    >
      {locale === "pt" && (
        <>
          <rect width="30" height="20" fill="#da291c" />
          <rect width="12" height="20" fill="#046a38" />
          <circle cx="12" cy="10" r="4.2" fill="none" stroke="#ffe900" strokeWidth="1.3" />
          <path d="M10 7.4h4v3.4a2 2 0 0 1-4 0z" fill="#da291c" stroke="#fff" strokeWidth="0.7" />
        </>
      )}
      {locale === "en" && (
        <>
          <defs>
            <clipPath id={`${uid}-t`}>
              <path d="M15 10h15v10zv10h-15zh-15v-10zv-10h15z" />
            </clipPath>
          </defs>
          <rect width="30" height="20" fill="#012169" />
          <path d="M0 0l30 20M30 0L0 20" stroke="#fff" strokeWidth="4" />
          <path d="M0 0l30 20M30 0L0 20" stroke="#c8102e" strokeWidth="2.4" clipPath={`url(#${uid}-t)`} />
          <path d="M15 0v20M0 10h30" stroke="#fff" strokeWidth="6" />
          <path d="M15 0v20M0 10h30" stroke="#c8102e" strokeWidth="3.6" />
        </>
      )}
      {locale === "es" && (
        <>
          <rect width="30" height="20" fill="#aa151b" />
          <rect y="5" width="30" height="10" fill="#f1bf00" />
        </>
      )}
      {locale === "fr" && (
        <>
          <rect width="10" height="20" fill="#0055a4" />
          <rect x="10" width="10" height="20" fill="#fff" />
          <rect x="20" width="10" height="20" fill="#ef4135" />
        </>
      )}
    </svg>
  );
}
