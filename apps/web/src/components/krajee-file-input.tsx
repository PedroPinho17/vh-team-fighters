"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ImagePlus, Trash2, Loader2, RefreshCw } from "lucide-react";
import { uploadImage } from "@/lib/admin-api";
import { UPLOAD_ACCEPT } from "@/lib/upload";
import { Label } from "@/components/ui/label";
import { cn, mediaUrl } from "@/lib/utils";

type Props = {
  label?: string;
  folder?: string;
  value?: string | null;
  onChange: (key: string | null) => void;
  optional?: boolean;
  /** Fixed preview frame: square for logos, wide for hero/cover. */
  preview?: "square" | "wide" | "auto";
  hint?: string;
  className?: string;
  /** Marks the file control invalid and points aria-describedby at the error. */
  invalid?: boolean;
  describedBy?: string;
};

/**
 * Upload de imagem com preview (substitui Krajee — estável em Next.js/React).
 * Mantém a mesma API de props usada no admin.
 */
export function KrajeeFileInput({
  label = "Imagem (opcional)",
  folder = "uploads",
  value,
  onChange,
  optional = true,
  preview = "auto",
  hint,
  className,
  invalid = false,
  describedBy,
}: Props) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewName, setPreviewName] = useState<string | null>(null);
  const [previewSize, setPreviewSize] = useState<string | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [remoteBroken, setRemoteBroken] = useState(false);

  /**
   * The key this component last reported through onChange. A `value` that differs from it
   * comes from outside (another item opened for editing, «Nova …», «Cancelar», a reset
   * after saving): the local preview of an earlier upload then belongs to a different
   * item and must go, or the form would show (and look like it saves) the wrong image.
   */
  const emittedRef = useRef<string | null>(value ?? null);

  function emit(key: string | null) {
    emittedRef.current = key;
    onChange(key);
  }

  const displayUrl = localPreview || (!remoteBroken ? mediaUrl(value) : null);
  const meta = previewName ?? (value ? value.split("/").pop() : null);

  useEffect(() => {
    setRemoteBroken(false);
    const next = value ?? null;
    if (next === emittedRef.current) return;
    emittedRef.current = next;
    setLocalPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setPreviewName(null);
    setPreviewSize(null);
    setError("");
    if (inputRef.current) inputRef.current.value = "";
  }, [value]);

  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

  async function onFile(file: File | undefined) {
    setRemoteBroken(false);
    if (!file) return;
    setError("");
    setPreviewName(file.name);
    setPreviewSize(`${(file.size / 1024).toFixed(1)} KB`);
    if (localPreview) URL.revokeObjectURL(localPreview);
    const objectUrl = URL.createObjectURL(file);
    setLocalPreview(objectUrl);
    setUploading(true);
    try {
      const { key } = await uploadImage(file, folder);
      emit(key);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Não foi possível carregar a imagem.");
      URL.revokeObjectURL(objectUrl);
      setLocalPreview(null);
      setPreviewName(null);
      setPreviewSize(null);
      emit(null);
      if (inputRef.current) inputRef.current.value = "";
    } finally {
      setUploading(false);
    }
  }

  function clear() {
    if (localPreview) URL.revokeObjectURL(localPreview);
    setLocalPreview(null);
    setPreviewName(null);
    setPreviewSize(null);
    setError("");
    setRemoteBroken(false);
    emit(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  const frameClass =
    preview === "square"
      ? "aspect-square w-full max-w-[9.5rem]"
      : preview === "wide"
        ? "aspect-[16/9] w-full"
        : "min-h-[7.5rem] w-full";

  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={inputId} className="text-sm text-cream/85">
        {label}
        {optional ? <span className="ml-1 font-normal text-muted">opcional</span> : null}
      </Label>

      {!displayUrl ? (
        <label
          htmlFor={inputId}
          className={cn(
            "group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-line-strong bg-ink/[0.02] px-4 text-center transition hover:border-accent/60 hover:bg-accent/[0.03]",
            frameClass,
            preview === "auto" && "py-10",
          )}
        >
          <ImagePlus className="h-7 w-7 text-muted transition group-hover:text-accent-bright" />
          <span className="text-sm text-muted">Escolher imagem</span>
          <span className="text-xs text-muted">JPG · PNG · WEBP</span>
        </label>
      ) : (
        <div className="overflow-hidden rounded-md border border-line bg-panel">
          <div
            className={cn(
              "relative flex items-center justify-center bg-ink/[0.04]",
              frameClass,
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={displayUrl}
              alt={previewName ?? "Preview"}
              className={cn(
                "object-contain",
                preview === "auto" ? "max-h-44 max-w-full p-3" : "h-full w-full p-3",
              )}
              onError={() => {
                if (!localPreview) setRemoteBroken(true);
              }}
            />
            {uploading && (
              <div className="absolute inset-0 flex items-center justify-center bg-panel/80">
                <Loader2 className="h-6 w-6 animate-spin text-accent-bright" />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 border-t border-line px-2.5 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs text-cream/85">{meta}</p>
              {previewSize ? <p className="text-[11px] text-muted">{previewSize}</p> : null}
            </div>
            <button
              type="button"
              className="inline-flex h-11 items-center gap-1.5 rounded px-2 text-xs text-muted transition hover:bg-white/5 hover:text-cream disabled:opacity-50 sm:pointer-fine:h-8"
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Trocar
            </button>
            <button
              type="button"
              className="inline-flex h-11 w-11 items-center justify-center rounded text-muted transition hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50 sm:pointer-fine:h-8 sm:pointer-fine:w-8"
              onClick={clear}
              disabled={uploading}
              aria-label="Remover imagem"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <input
        id={inputId}
        ref={inputRef}
        type="file"
        accept={UPLOAD_ACCEPT}
        className="sr-only"
        disabled={uploading}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        onChange={(e) => void onFile(e.target.files?.[0])}
      />

      {hint ? <p className="text-xs leading-relaxed text-muted">{hint}</p> : null}
      {error ? <p className="text-sm text-red-300">{error}</p> : null}
    </div>
  );
}
