/**
 * Path to redirect to when a news post was found under an old slug, or null when the
 * requested slug is the current one. The API returns the post under its new slug.
 */
export function movedPostPath(requested: string, current: string | null | undefined): string | null {
  if (!current) return null;
  let asked = requested;
  try {
    asked = decodeURIComponent(requested);
  } catch {
    // Malformed escape: compare as is.
  }
  return asked === current ? null : `/noticias/${encodeURIComponent(current)}`;
}
