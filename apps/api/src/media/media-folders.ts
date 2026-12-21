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
  "cvs",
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

/** Coach / fighter CV PDF uploads (folder `cvs/` only). */
export const CV_CONTENT_TYPE = "application/pdf";
export const CV_EXT = "pdf";
export const CV_MAX_BYTES = 10 * 1024 * 1024;
export const CV_MAGIC = Buffer.from("%PDF-");

/**
 * Gallery videos (folder `gallery/` only): mp4 or webm, checked by their first bytes after
 * the upload (see MediaService.assertVideoObjectValid), never transcoded.
 */
export const VIDEO_CONTENT_TYPES = ["video/mp4", "video/webm"] as const;
export type VideoContentType = (typeof VIDEO_CONTENT_TYPES)[number];
export const VIDEO_EXT_BY_TYPE: Record<VideoContentType, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
};
export const VIDEO_MAX_BYTES = 100 * 1024 * 1024;
export const VIDEO_FOLDERS = ["gallery"] as const;
export const VIDEO_FOLDER_MESSAGE = "Vídeos só são permitidos na galeria.";
export const VIDEO_SIZE_MESSAGE = "O vídeo tem de ter entre 1 byte e 100 MB.";
export const VIDEO_FORMAT_MESSAGE = "O ficheiro não é um vídeo MP4 ou WebM válido.";
export const VIDEO_KEY_INVALID_MESSAGE = "Chave de vídeo inválida — carrega o vídeo outra vez.";

/** `gallery/<uuid>.mp4|webm`, as presign issues them. */
export function isVideoKey(value: string): boolean {
  return isMediaKey(value) && /^gallery\/[A-Za-z0-9-]+\.(mp4|webm)$/.test(value);
}

/**
 * Container type from the first bytes: ISO BMFF (`ftyp` box at offset 4) for mp4,
 * EBML header 1A 45 DF A3 for webm; null for anything else.
 */
export function sniffVideoType(header: Uint8Array): VideoContentType | null {
  if (header.length >= 8 && Buffer.from(header.subarray(4, 8)).toString("latin1") === "ftyp") {
    return "video/mp4";
  }
  if (header.length >= 4 && header[0] === 0x1a && header[1] === 0x45 && header[2] === 0xdf && header[3] === 0xa3) {
    return "video/webm";
  }
  return null;
}

export const PRESIGN_CONTENT_TYPES = [...MEDIA_CONTENT_TYPES, CV_CONTENT_TYPE, ...VIDEO_CONTENT_TYPES] as const;

export const PRESIGN_CONTENT_TYPE_MESSAGE =
  "contentType inválido — use image/jpeg, image/png, image/webp, image/avif, application/pdf, video/mp4 ou video/webm.";

export const CV_PDF_FOLDER_MESSAGE = "PDF só é permitido na pasta cvs.";
export const CV_IMAGE_IN_CVS_MESSAGE = "A pasta cvs só aceita ficheiros PDF.";
export const CV_SIZE_MESSAGE = "O CV em PDF tem de ter entre 1 byte e 10 MB.";
export const CV_MAGIC_MESSAGE = "O ficheiro não é um PDF válido.";
export const CV_KEY_INVALID_MESSAGE = "Chave de CV inválida — use uma chave cvs/….pdf.";

/** True when `value` is a safe media key under `cvs/` ending in `.pdf`. */
export function isCvKey(value: string): boolean {
  return isMediaKey(value) && value.startsWith("cvs/") && value.endsWith(".pdf");
}

/** True when `value` is a safe media key under `branding/`. */
export function isBrandingKey(value: string): boolean {
  return isMediaKey(value) && value.startsWith("branding/");
}

/**
 * True when the CV key was issued for this person: `cvs/{personId}_{uuid}.pdf`.
 * Prevents binding another person's (or an orphan) object at confirm time.
 */
export function isCvKeyForPerson(key: string, personId: string): boolean {
  const id = personId.trim();
  if (!id || !/^[A-Za-z0-9._-]+$/.test(id)) return false;
  return isCvKey(key) && key.startsWith(`cvs/${id}_`);
}

export const CV_OWNER_REQUIRED_MESSAGE =
  "Para carregar um CV, indica o identificador da pessoa (ownerId).";
export const CV_OWNER_INVALID_MESSAGE = "Identificador da pessoa inválido para o CV.";
/** CV / Graduações / dados de carreira — coach profiles only (admin nested routes + cvs presign). */
export const PERSON_CAREER_COACH_ONLY =
  "As graduações, o CV e os dados de carreira só estão disponíveis para treinadores.";
/** Percurso (milestones) — coaches and athletes. Separate from the coach-only career rule. */
export const PERSON_MILESTONES_ROLE_ONLY =
  "O percurso só está disponível para treinadores e atletas.";
export const CV_PERSON_NOT_FOUND_MESSAGE = "Pessoa não encontrada.";

/**
 * Folders kept in the PRIVATE bucket (S3_PRIVATE_BUCKET): no anonymous or website read.
 * Athlete photos and coach CVs are served only through the API with a permission check;
 * assistant documents only by their own admin route. The storage key stays the same, the
 * bucket is chosen by the key's first segment.
 */
export const PRIVATE_FOLDERS = ["members", "cvs", "assistant-docs"] as const;

export type PrivateFolder = (typeof PRIVATE_FOLDERS)[number];

export function isPrivateKey(key: string): boolean {
  const folder = key.trim().split("/", 1)[0];
  return (PRIVATE_FOLDERS as readonly string[]).includes(folder);
}

/**
 * Who may read (and upload to) a private folder through /api/admin/media. A role needs any
 * one of the listed areas. assistant-docs is absent on purpose: it has its own route.
 */
export const PRIVATE_FOLDER_READ_AREAS = {
  members: ["clube.atletas", "clube.socios", "clube.inscritos", "clube.pagamentos"],
  cvs: ["site.people"],
} as const;

export type ReadablePrivateFolder = keyof typeof PRIVATE_FOLDER_READ_AREAS;

export function readablePrivateFolder(folder: string): ReadablePrivateFolder | null {
  return Object.prototype.hasOwnProperty.call(PRIVATE_FOLDER_READ_AREAS, folder)
    ? (folder as ReadablePrivateFolder)
    : null;
}
