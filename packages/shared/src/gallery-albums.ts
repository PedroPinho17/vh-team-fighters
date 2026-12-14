/**
 * Category of a gallery album: a fixed list, shown on the site as a pill above the album title
 * (translated there) and picked in the backoffice. Null = no category (no pill).
 */
export const GALLERY_ALBUM_CATEGORIES = ["TRAINING", "COMPETITION", "GRADUATION", "EVENT", "OTHER"] as const;

export type GalleryAlbumCategory = (typeof GALLERY_ALBUM_CATEGORIES)[number];

/** Backoffice labels (pt-PT). The site uses its own translated labels. */
export const GALLERY_ALBUM_CATEGORY_LABELS: Record<GalleryAlbumCategory, string> = {
  TRAINING: "Treinos",
  COMPETITION: "Competição",
  GRADUATION: "Graduação",
  EVENT: "Eventos",
  OTHER: "Outros",
};

export function isGalleryAlbumCategory(value: unknown): value is GalleryAlbumCategory {
  return typeof value === "string" && (GALLERY_ALBUM_CATEGORIES as readonly string[]).includes(value);
}
