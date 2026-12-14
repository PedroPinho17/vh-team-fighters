import { apiErrorMessage } from "@vh/shared";
import { getApiBase } from "@/lib/api";
import { imageUploadError, pdfUploadError, videoUploadError } from "@/lib/upload";

/**
 * API error with the HTTP status and the pt-PT message sent by the API. `body` is the
 * parsed JSON response, when there was one (e.g. the matches of a duplicate 409).
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body: unknown = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function parseJsonBody(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export async function adminFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  const res = await fetch(`${getApiBase()}${path}`, {
    ...options,
    credentials: "include",
    headers: isFormData
      ? { ...(options.headers ?? {}) }
      : {
          "Content-Type": "application/json",
          ...(options.headers ?? {}),
        },
  });
  if (!res.ok) {
    // Nest sends { message: string | string[] }; show that text, never raw JSON.
    const text = await res.text().catch(() => "");
    throw new ApiError(res.status, apiErrorMessage(res.status, text), parseJsonBody(text));
  }
  return res.json() as Promise<T>;
}

export async function uploadImage(file: File, folder = "uploads") {
  const invalid = imageUploadError(file);
  if (invalid) throw new Error(invalid);
  const { key, uploadUrl, publicUrl } = await adminFetch<{
    key: string;
    uploadUrl: string;
    /** null for private folders (members/, cvs/): read them with mediaUrl(key). */
    publicUrl: string | null;
  }>("/api/admin/media/presign", {
    method: "POST",
    body: JSON.stringify({ contentType: file.type, folder, contentLength: file.size }),
  });
  const put = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type },
    body: file,
  });
  if (!put.ok) throw new Error("Não foi possível enviar a imagem. Tenta novamente.");
  return { key, publicUrl };
}

/**
 * Presign + PUT a gallery video (mp4/webm, up to 100 MB) with upload progress (0–1). The API
 * checks the file's real format when the gallery item is saved.
 */
export async function uploadVideo(
  file: File,
  onProgress?: (fraction: number) => void,
  folder = "gallery",
): Promise<{ key: string; publicUrl: string | null }> {
  const invalid = videoUploadError(file);
  if (invalid) throw new Error(invalid);
  const { key, uploadUrl, publicUrl } = await adminFetch<{
    key: string;
    uploadUrl: string;
    publicUrl: string | null;
  }>("/api/admin/media/presign", {
    method: "POST",
    body: JSON.stringify({ contentType: file.type, folder, contentLength: file.size }),
  });
  // XHR, not fetch: fetch has no upload progress, and a 100 MB upload needs feedback.
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl);
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total);
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error("Não foi possível enviar o vídeo. Tenta novamente."));
    xhr.onerror = () => reject(new Error("Não foi possível enviar o vídeo. Verifica a ligação e tenta novamente."));
    xhr.send(file);
  });
  onProgress?.(1);
  return { key, publicUrl };
}

/**
 * Presign + PUT a CV PDF (no crop). Keys are person-scoped (`cvs/{ownerId}_{uuid}.pdf`).
 * `ownerId` is required so confirm cannot bind another person's object.
 */
export async function uploadPdf(file: File, ownerId: string, folder = "cvs") {
  const invalid = pdfUploadError(file);
  if (invalid) throw new Error(invalid);
  if (!ownerId.trim()) throw new Error("Identificador da pessoa em falta para o CV.");
  const { key, uploadUrl, publicUrl } = await adminFetch<{
    key: string;
    uploadUrl: string;
    publicUrl: string | null;
  }>("/api/admin/media/presign", {
    method: "POST",
    body: JSON.stringify({
      contentType: file.type,
      folder,
      contentLength: file.size,
      ownerId: ownerId.trim(),
    }),
  });
  const put = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type },
    body: file,
  });
  if (!put.ok) throw new Error("Não foi possível enviar o PDF. Tenta novamente.");
  return { key, publicUrl };
}
