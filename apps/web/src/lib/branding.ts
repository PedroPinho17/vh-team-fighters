import type { Metadata } from "next";
import { publicGet } from "@/lib/api";
import { mediaUrl } from "@/lib/utils";

type HomeBranding = {
  logoKey?: string | null;
  faviconKey?: string | null;
  updatedAt?: string | Date | null;
};

const FALLBACK_LOGO = "/logo.png";

export const STATIC_FAVICON = { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" };
export const STATIC_APPLE_TOUCH_ICON = {
  url: "/icons/apple-touch-icon.png",
  sizes: "180x180",
  type: "image/png",
};

export type Branding = {
  logoUrl: string;
  /** CMS favicon URL (with ?v= cache bust), or null when no favicon was uploaded. */
  cmsFaviconUrl: string | null;
  hasCmsLogo: boolean;
  hasCmsFavicon: boolean;
  updatedAt: string | Date | null;
};

export async function getBranding(): Promise<Branding> {
  try {
    const home = await publicGet<HomeBranding>("/api/public/home");
    const version = home.updatedAt ?? null;
    const cmsFaviconUrl = home.faviconKey ? mediaUrl(home.faviconKey, version) : null;
    return {
      logoUrl: mediaUrl(home.logoKey, version) || FALLBACK_LOGO,
      cmsFaviconUrl,
      hasCmsLogo: Boolean(home.logoKey),
      hasCmsFavicon: Boolean(cmsFaviconUrl),
      updatedAt: version,
    };
  } catch {
    return {
      logoUrl: FALLBACK_LOGO,
      cmsFaviconUrl: null,
      hasCmsLogo: false,
      hasCmsFavicon: false,
      updatedAt: null,
    };
  }
}

const ICON_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  webp: "image/webp",
};

/** MIME type from the file extension (query string ignored), or undefined if unknown. */
export function iconTypeFromUrl(url: string): string | undefined {
  const path = url.split(/[?#]/)[0];
  const ext = /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase();
  return ext ? ICON_TYPES[ext] : undefined;
}

/**
 * Tab icon: the CMS favicon when one was uploaded, else the static 192px PWA icon.
 * The apple-touch-icon is always the static 180x180 PNG (iOS needs that exact size).
 */
type IconEntry = { url: string; sizes?: string; type?: string };

export type FaviconIcons = {
  icon: IconEntry[];
  shortcut: string;
  apple: IconEntry[];
} & NonNullable<Metadata["icons"]>;

export function faviconMetadata(
  branding: Pick<Branding, "hasCmsFavicon" | "cmsFaviconUrl">,
): FaviconIcons {
  const cms = branding.hasCmsFavicon && branding.cmsFaviconUrl ? branding.cmsFaviconUrl : null;
  if (!cms) {
    return {
      icon: [STATIC_FAVICON],
      shortcut: STATIC_FAVICON.url,
      apple: [STATIC_APPLE_TOUCH_ICON],
    };
  }
  const type = iconTypeFromUrl(cms);
  return {
    // CMS only — a sized static icon in the same list makes Chrome prefer it over the upload.
    icon: [type ? { url: cms, type } : { url: cms }],
    shortcut: cms,
    apple: [STATIC_APPLE_TOUCH_ICON],
  };
}
