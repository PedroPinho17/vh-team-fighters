import { publicGet } from "@/lib/api";
import { SITE_HOME_TAG } from "@/lib/cache-tags";
import { mediaUrl } from "@/lib/utils";

type HomeBranding = {
  logoKey?: string | null;
  faviconKey?: string | null;
  updatedAt?: string | Date | null;
};

const FALLBACK_LOGO = "/logo.png";

export async function getBranding() {
  try {
    const home = await publicGet<HomeBranding>("/api/public/home", {
      tags: [SITE_HOME_TAG],
    });
    const version = home.updatedAt ?? null;
    return {
      logoUrl: mediaUrl(home.logoKey, version) || FALLBACK_LOGO,
      faviconUrl: mediaUrl(home.faviconKey, version) || FALLBACK_LOGO,
      hasCmsLogo: Boolean(home.logoKey),
      hasCmsFavicon: Boolean(home.faviconKey),
      updatedAt: version,
    };
  } catch {
    return {
      logoUrl: FALLBACK_LOGO,
      faviconUrl: FALLBACK_LOGO,
      hasCmsLogo: false,
      hasCmsFavicon: false,
      updatedAt: null as string | Date | null,
    };
  }
}
