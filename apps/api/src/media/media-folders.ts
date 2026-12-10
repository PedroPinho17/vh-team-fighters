/**
 * Upload folders accepted by POST /api/admin/media/presign. Single source of truth for
 * the presign DTO, MediaService and the IsSafeUrl({ allowMediaKey }) validator.
 */
export const MEDIA_FOLDERS = [
  "uploads",
  "gallery",
  "people",
  "posts",
  "events",
  "branding",
  "home",
  "sponsors",
  "associacao",
  "modalities",
  "members",
  "history",
  "avatars",
  "pages",
] as const;

export type MediaFolder = (typeof MEDIA_FOLDERS)[number];

/** A storage key as returned by presign: "<folder>/<name>" with a safe file name. */
export const MEDIA_KEY_PATTERN = new RegExp(`^(?:${MEDIA_FOLDERS.join("|")})/[A-Za-z0-9._-]+$`);

export function isMediaKey(value: string): boolean {
  return MEDIA_KEY_PATTERN.test(value) && !value.includes("..");
}

/**
 * Raster image types accepted for upload. SVG, HTML and anything else that a browser can
 * execute are never allowed (stored XSS through the public bucket).
 */
export const MEDIA_CONTENT_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;

export type MediaContentType = (typeof MEDIA_CONTENT_TYPES)[number];

export const MEDIA_EXT_BY_TYPE: Record<MediaContentType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

/** Largest upload accepted (bytes). Signed into the presigned PUT as Content-Length. */
export const MEDIA_MAX_BYTES = 10 * 1024 * 1024;

export const MEDIA_CONTENT_TYPE_MESSAGE =
  "contentType inválido — use image/jpeg, image/png, image/webp ou image/avif.";

export const MEDIA_SIZE_MESSAGE = "A imagem tem de ter entre 1 byte e 10 MB.";
