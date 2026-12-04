import { LazyMap } from "@/components/lazy-map";
import { mapsSearchUrl, resolveMapEmbedUrl } from "@/lib/maps";

export type PublicContactMapProps = {
  mapEmbedUrl?: string | null;
  address?: string | null;
  title: string;
  privacyHint: string;
  loadLabel: string;
  openMapExternalLabel: string;
  /** Label for the dark box that only links out to Google Maps (no embed). */
  externalMapLabel: string;
};

/**
 * Shared map block for home contact + /contactos.
 * Precedence: valid embed URL → address-derived embed → external link → nothing.
 */
export function PublicContactMap({
  mapEmbedUrl,
  address,
  title,
  privacyHint,
  loadLabel,
  openMapExternalLabel,
  externalMapLabel,
}: PublicContactMapProps) {
  const trimmedAddress = address?.trim() || null;
  const embedUrl = resolveMapEmbedUrl(mapEmbedUrl, trimmedAddress);

  if (embedUrl) {
    const fallbackHref = trimmedAddress ? mapsSearchUrl(trimmedAddress) : "https://www.google.com/maps";
    return (
      <LazyMap
        embedUrl={embedUrl}
        title={title}
        fallbackHref={fallbackHref}
        fallbackLabel={openMapExternalLabel}
        privacyHint={privacyHint}
        loadLabel={loadLabel}
      />
    );
  }

  if (trimmedAddress) {
    return (
      <a
        href={mapsSearchUrl(trimmedAddress)}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-64 items-center justify-center border border-line bg-ink text-sm uppercase tracking-widest text-accent-bright md:h-72"
      >
        {externalMapLabel}
      </a>
    );
  }

  return null;
}
