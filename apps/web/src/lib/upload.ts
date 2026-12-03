/** Mirrors the API's presign rules (apps/api/src/media/media-folders.ts). */
export const UPLOAD_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;

export const UPLOAD_MAX_BYTES = 10 * 1024 * 1024;

/** Value for `<input type="file" accept>`. */
export const UPLOAD_ACCEPT = UPLOAD_IMAGE_TYPES.join(",");

/** pt-PT error for a file the API would refuse, or null when it can be uploaded. */
export function imageUploadError(file: { type: string; size: number }): string | null {
  if (!(UPLOAD_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return "Formato não suportado. Usa JPEG, PNG, WebP ou AVIF.";
  }
  if (file.size < 1) return "O ficheiro está vazio.";
  if (file.size > UPLOAD_MAX_BYTES) return "A imagem excede o limite de 10 MB.";
  return null;
}
