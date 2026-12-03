import { apiErrorMessage } from "@vh/shared";
import { getApiBase } from "@/lib/api";
import { imageUploadError } from "@/lib/upload";

/** API error with the HTTP status and the pt-PT message sent by the API. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function adminFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${getApiBase()}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
  });
  if (!res.ok) {
    // Nest sends { message: string | string[] }; show that text, never raw JSON.
    throw new ApiError(res.status, apiErrorMessage(res.status, await res.text().catch(() => "")));
  }
  return res.json() as Promise<T>;
}

export async function uploadImage(file: File, folder = "uploads") {
  const invalid = imageUploadError(file);
  if (invalid) throw new Error(invalid);
  const { key, uploadUrl, publicUrl } = await adminFetch<{
    key: string;
    uploadUrl: string;
    publicUrl: string;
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
