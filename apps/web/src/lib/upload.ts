/** Mirrors the API's presign rules (apps/api/src/media/media-folders.ts). */
export const UPLOAD_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;

export const UPLOAD_MAX_BYTES = 10 * 1024 * 1024;

/** Coach / fighter CV PDF — same 10 MB cap as the API (`CV_MAX_BYTES`). */
export const CV_MAX_BYTES = 10 * 1024 * 1024;

export const CV_CONTENT_TYPE = "application/pdf";

/** Value for `<input type="file" accept>`. */
export const UPLOAD_ACCEPT = UPLOAD_IMAGE_TYPES.join(",");

/** Value for CV `<input type="file" accept>`. */
export const CV_ACCEPT = CV_CONTENT_TYPE;

/** Gallery videos — same rules as the API (`VIDEO_CONTENT_TYPES`, `VIDEO_MAX_BYTES`). */
export const UPLOAD_VIDEO_TYPES = ["video/mp4", "video/webm"] as const;
export const VIDEO_MAX_BYTES = 100 * 1024 * 1024;
export const VIDEO_ACCEPT = UPLOAD_VIDEO_TYPES.join(",");

/** Client error for a video the API would refuse, or null when it can be uploaded. */
export function videoUploadError(file: { type: string; size: number }): string | null {
  if (!(UPLOAD_VIDEO_TYPES as readonly string[]).includes(file.type)) {
    return "Formato não suportado. Usa um vídeo MP4 ou WebM.";
  }
  if (file.size < 1) return "O ficheiro está vazio.";
  if (file.size > VIDEO_MAX_BYTES) {
    return "O vídeo excede o limite de 100 MB. Exporta-o com menor resolução ou mais curto.";
  }
  return null;
}

export type ImageUploadErrorMessages = {
  unsupported: string;
  empty: string;
  tooLarge: string;
};

export type PdfUploadErrorMessages = {
  unsupported: string;
  empty: string;
  tooLarge: string;
};

const DEFAULT_UPLOAD_ERRORS: ImageUploadErrorMessages = {
  unsupported: "Formato não suportado. Usa JPEG, PNG, WebP ou AVIF.",
  empty: "O ficheiro está vazio.",
  tooLarge: "A imagem excede o limite de 10 MB.",
};

const DEFAULT_PDF_UPLOAD_ERRORS: PdfUploadErrorMessages = {
  unsupported: "Formato não suportado. Usa um ficheiro PDF.",
  empty: "O ficheiro está vazio.",
  tooLarge: "O PDF excede o limite de 10 MB.",
};

/** Client error for a file the API would refuse, or null when it can be uploaded. */
export function imageUploadError(
  file: { type: string; size: number },
  messages: ImageUploadErrorMessages = DEFAULT_UPLOAD_ERRORS,
): string | null {
  if (!(UPLOAD_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return messages.unsupported;
  }
  if (file.size < 1) return messages.empty;
  if (file.size > UPLOAD_MAX_BYTES) return messages.tooLarge;
  return null;
}

/** Client error for a CV PDF the API would refuse, or null when it can be uploaded. */
export function pdfUploadError(
  file: { type: string; size: number },
  messages: PdfUploadErrorMessages = DEFAULT_PDF_UPLOAD_ERRORS,
): string | null {
  if (file.type !== CV_CONTENT_TYPE) {
    return messages.unsupported;
  }
  if (file.size < 1) return messages.empty;
  if (file.size > CV_MAX_BYTES) return messages.tooLarge;
  return null;
}
