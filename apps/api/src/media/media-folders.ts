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
] as const;

export type MediaFolder = (typeof MEDIA_FOLDERS)[number];

/** A storage key as returned by presign: "<folder>/<name>" with a safe file name. */
export const MEDIA_KEY_PATTERN = new RegExp(`^(?:${MEDIA_FOLDERS.join("|")})/[A-Za-z0-9._-]+$`);

export function isMediaKey(value: string): boolean {
  return MEDIA_KEY_PATTERN.test(value) && !value.includes("..");
}
