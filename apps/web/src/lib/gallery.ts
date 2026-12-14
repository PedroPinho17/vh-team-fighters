/** Album of a gallery photo as the API sends it; `name` comes translated (Portuguese fallback). */
export type GalleryAlbumRef = {
  id: string;
  slug: string;
  name: string;
  sortOrder?: number | null;
  /** Photo chosen as cover in the backoffice; null or not among the photos = the first one. */
  coverItemId?: string | null;
  /** Fixed category chosen in the backoffice (GALLERY_ALBUM_CATEGORIES), or null. */
  category?: string | null;
};

export type PublicGalleryItem = {
  id: string;
  imageKey: string;
  /** Gallery video (mp4/webm); `imageKey` is then its cover. */
  videoKey?: string | null;
  alt?: string | null;
  album?: GalleryAlbumRef | null;
  createdAt?: string | null;
};

/** Album name shown on the site, or "" when the photo has no album. */
export function galleryAlbumName(item: { album?: GalleryAlbumRef | null }): string {
  return item.album?.name?.trim() || "";
}
