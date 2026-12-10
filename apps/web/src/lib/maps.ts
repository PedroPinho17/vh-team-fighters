export function mapsSearchUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

/** Google Maps directions to a lat/lng pin. */
export function mapsDirectionsUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
}

export const CARTO_DARK_TILES =
  "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";

export const CARTO_ATTRIBUTION = "© OpenStreetMap · © CARTO";

export const DEFAULT_PIN_LOGO = "/logo.png";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Only same-origin paths ("/x", not "//x") or absolute http(s) URLs may reach the pin;
 * anything else (javascript:, data:, protocol-relative, garbage) falls back to the crest.
 */
export function safePinLogoUrl(raw: string | null | undefined): string {
  const value = raw?.trim();
  if (!value) return DEFAULT_PIN_LOGO;
  if (value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")) return value;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    /* not an absolute URL */
  }
  return DEFAULT_PIN_LOGO;
}

/** HTML for the Leaflet divIcon club pin; the logo URL is validated and attribute-escaped. */
export function clubPinIconHtml(logoUrl: string | null | undefined): string {
  const src = escapeHtml(safePinLogoUrl(logoUrl));
  return `<div style="position:relative;width:76px;height:92px" aria-hidden="true" data-testid="club-leaflet-pin">
      <div style="position:absolute;left:50%;top:38px;width:76px;height:76px;transform:translate(-50%,-50%);border-radius:9999px;box-shadow:0 0 0 8px rgba(217,31,38,.18);pointer-events:none"></div>
      <div style="position:absolute;left:50%;top:0;display:flex;width:76px;height:76px;transform:translateX(-50%);align-items:center;justify-content:center;border-radius:9999px;border:3px solid #d91f26;background:#0b0b0c">
        <img src="${src}" alt="" style="width:40px;height:40px;object-fit:contain" data-testid="club-leaflet-pin-logo" />
      </div>
      <div style="position:absolute;left:50%;bottom:0;width:0;height:0;transform:translateX(-50%);border-left:8px solid transparent;border-right:8px solid transparent;border-top:14px solid #d91f26"></div>
    </div>`;
}

/** Free embed (no API key): query-string form Google still serves in an iframe. */
export function mapsEmbedUrlFromAddress(address: string): string {
  return `https://www.google.com/maps?q=${encodeURIComponent(address.trim())}&output=embed`;
}

/**
 * Only Google Maps embed URLs may be framed: CMS values and address-derived embeds.
 * Accepts /maps/embed… and /maps?…&output=embed; rejects other hosts, http:, javascript:.
 */
export function isGoogleMapsEmbedUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  const value = url.trim();
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" || parsed.origin !== "https://www.google.com") return false;
    if (parsed.pathname.startsWith("/maps/embed")) return true;
    return parsed.pathname === "/maps" && parsed.searchParams.get("output") === "embed";
  } catch {
    return false;
  }
}

/** Admin-stored embeds must be the official Incorporar URL (/maps/embed), not the q= form. */
export function isStoredGoogleMapsEmbedUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return (
      parsed.protocol === "https:" &&
      parsed.origin === "https://www.google.com" &&
      parsed.pathname.startsWith("/maps/embed")
    );
  } catch {
    return false;
  }
}

/**
 * If the admin pasted a whole &lt;iframe …&gt; tag, pull out src; otherwise use the trimmed string.
 * Returns a stored-valid embed URL, or null when empty/invalid.
 */
export function extractGoogleMapsEmbedSrc(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  const quoted = trimmed.match(/<iframe\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i);
  const bare = trimmed.match(/<iframe\b[^>]*\bsrc\s*=\s*([^\s>]+)/i);
  if (quoted?.[1]) candidate = quoted[1].trim();
  else if (bare?.[1]) candidate = bare[1].trim();

  return isStoredGoogleMapsEmbedUrl(candidate) ? candidate : null;
}

/**
 * Precedence for public pages: valid CMS embed → address-derived embed → null
 * (caller then shows external-link fallback or nothing).
 */
export function resolveMapEmbedUrl(
  mapEmbedUrl: string | null | undefined,
  address: string | null | undefined,
): string | null {
  if (isGoogleMapsEmbedUrl(mapEmbedUrl)) return mapEmbedUrl.trim();
  const trimmed = address?.trim();
  if (!trimmed) return null;
  const derived = mapsEmbedUrlFromAddress(trimmed);
  return isGoogleMapsEmbedUrl(derived) ? derived : null;
}
