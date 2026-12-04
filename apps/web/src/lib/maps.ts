export function mapsSearchUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

/**
 * Only Google Maps embed URLs may be framed on the home page: the value comes from the
 * CMS, so anything else (other hosts, http:, javascript:) is rejected.
 */
export function isGoogleMapsEmbedUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  const value = url.trim();
  if (!value.startsWith("https://www.google.com/maps/embed")) return false;
  try {
    const parsed = new URL(value);
    return parsed.origin === "https://www.google.com" && parsed.pathname.startsWith("/maps/embed");
  } catch {
    return false;
  }
}
