"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDropzone } from "react-dropzone";
import Cropper, { type Area } from "react-easy-crop";
import { ImagePlus, Trash2, Loader2, RefreshCw } from "lucide-react";
import { uploadImage } from "@/lib/admin-api";
import { imageUploadError, UPLOAD_ACCEPT } from "@/lib/upload";
import { getFormat } from "@/lib/format";
import { FORM_FIELDS_COPY } from "@/lib/i18n/form-fields";
import { localize } from "@/lib/i18n/pack";
import type { PublicLocale } from "@/lib/locale";
import { FieldLabel } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { cn, mediaUrl } from "@/lib/utils";

export type FileUploadProps = {
  label?: string;
  folder?: string;
  value?: string | null;
  onChange: (key: string | null) => void;
  optional?: boolean;
  /** Fixed preview frame: square for logos, wide for hero/cover, portrait for people. */
  preview?: "square" | "wide" | "portrait" | "auto";
  hint?: string;
  className?: string;
  /** Marks the file control invalid and points aria-describedby at the error. */
  invalid?: boolean;
  describedBy?: string;
  /**
   * Crop aspect after pick. `1` square, `16/9` wide, `4/5` portrait, `null` free
   * (crop modal still opens so the admin can pick a preset or keep the original).
   * Defaults from preview: square→1, wide→16/9, portrait→4/5, else null.
   */
  aspect?: number | null;
  /** UI language; admin defaults to Portuguese. Use the site locale on public pages. */
  locale?: PublicLocale;
};

export const ASPECT_WIDE = 16 / 9;
/** Portrait crop used for lutadores / treinadores (matches public cards). */
export const ASPECT_PORTRAIT = 4 / 5;

export type CropAspectPreset = "original" | "1:1" | "4:5" | "16:9";

export function cropAspectFromPreset(preset: CropAspectPreset): number | undefined {
  if (preset === "1:1") return 1;
  if (preset === "4:5") return ASPECT_PORTRAIT;
  if (preset === "16:9") return ASPECT_WIDE;
  return undefined;
}

export function presetFromAspect(aspect: number | null | undefined): CropAspectPreset {
  if (aspect == null) return "original";
  if (Math.abs(aspect - 1) < 0.001) return "1:1";
  if (Math.abs(aspect - ASPECT_PORTRAIT) < 0.001) return "4:5";
  if (Math.abs(aspect - ASPECT_WIDE) < 0.001) return "16:9";
  return "original";
}

function resolveAspect(
  aspect: FileUploadProps["aspect"],
  preview: NonNullable<FileUploadProps["preview"]>,
): number | null {
  if (aspect !== undefined) return aspect;
  if (preview === "square") return 1;
  if (preview === "wide") return ASPECT_WIDE;
  if (preview === "portrait") return ASPECT_PORTRAIT;
  return null;
}

async function loadImage(src: string, readFailed: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.addEventListener("load", () => resolve(img));
    img.addEventListener("error", () => reject(new Error(readFailed)));
    img.src = src;
  });
}

/** Export the cropped region as a WebP File for uploadImage. */
export async function cropImageToWebpFile(
  imageSrc: string,
  crop: Area,
  fileName = "crop.webp",
  messages?: { readFailed: string; cropFailed: string; exportFailed: string },
): Promise<File> {
  const copy = messages ?? {
    readFailed: "Não foi possível ler a imagem.",
    cropFailed: "Não foi possível recortar a imagem.",
    exportFailed: "Não foi possível exportar a imagem.",
  };
  const image = await loadImage(imageSrc, copy.readFailed);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(crop.width));
  canvas.height = Math.max(1, Math.round(crop.height));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(copy.cropFailed);
  ctx.drawImage(
    image,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error(copy.exportFailed))),
      "image/webp",
      0.92,
    );
  });
  return new File([blob], fileName, { type: "image/webp" });
}

type CropState = {
  src: string;
  name: string;
  original: File;
};

/**
 * Image upload with drag-and-drop, preview, optional crop, and the same value/key
 * reset behaviour as the previous KrajeeFileInput.
 */
export function FileUpload({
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
  aspect: aspectProp,
  locale = "pt",
}: FileUploadProps) {
  const inputId = useId();
  const errorId = `${inputId}-err`;
  const copy = localize(FORM_FIELDS_COPY.fileUpload, locale);
  const { formatNumber } = getFormat(locale);
  const uploadErrors = {
    unsupported: copy.unsupported,
    empty: copy.empty,
    tooLarge: copy.tooLarge,
  };
  const [previewName, setPreviewName] = useState<string | null>(null);
  const [previewSize, setPreviewSize] = useState<string | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [remoteBroken, setRemoteBroken] = useState(false);
  const [cropState, setCropState] = useState<CropState | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedArea, setCroppedArea] = useState<Area | null>(null);
  const [cropPreset, setCropPreset] = useState<CropAspectPreset>("original");
  const [portalReady, setPortalReady] = useState(false);

  const defaultAspect = resolveAspect(aspectProp, preview);
  const liveAspect = cropAspectFromPreset(cropPreset);

  /**
   * The key this component last reported through onChange. A `value` that differs from it
   * comes from outside (another item opened for editing, «Nova …», «Cancelar», a reset
   * after saving): the local preview of an earlier upload then belongs to a different
   * item and must go, or the form would show (and look like it saves) the wrong image.
   */
  const emittedRef = useRef<string | null>(value ?? null);
  const openingRef = useRef(false);

  function emit(key: string | null) {
    emittedRef.current = key;
    onChange(key);
  }

  const displayUrl = localPreview || (!remoteBroken ? mediaUrl(value) : null);
  const meta = previewName ?? (value ? value.split("/").pop() : null);

  useEffect(() => {
    setPortalReady(true);
  }, []);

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
    setCropState(null);
  }, [value]);

  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

  const uploadFile = useCallback(
    async (file: File) => {
      setRemoteBroken(false);
      setError("");
      const clientError = imageUploadError(file, uploadErrors);
      if (clientError) {
        setError(clientError);
        return;
      }
      setPreviewName(file.name);
      setPreviewSize(`${formatNumber(file.size / 1024, { maximumFractionDigits: 1 })} KB`);
      setLocalPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(file);
      });
      setUploading(true);
      try {
        const { key } = await uploadImage(file, folder);
        emit(key);
      } catch (err) {
        console.error(err);
        setError(err instanceof Error ? err.message : copy.uploadFailed);
        setLocalPreview((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
        setPreviewName(null);
        setPreviewSize(null);
        emit(null);
      } finally {
        setUploading(false);
      }
    },
    // emit closes over onChange/folder; intentional per-render
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [folder, onChange, locale],
  );

  async function onPicked(file: File | undefined) {
    if (!file) return;
    const clientError = imageUploadError(file, uploadErrors);
    if (clientError) {
      setError(clientError);
      return;
    }
    const src = URL.createObjectURL(file);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setCroppedArea(null);
    setCropPreset(presetFromAspect(defaultAspect));
    setCropState({
      src,
      name: file.name.replace(/\.[^.]+$/, "") + ".webp",
      original: file,
    });
  }

  async function confirmCrop() {
    if (!cropState || !croppedArea) return;
    try {
      const file = await cropImageToWebpFile(cropState.src, croppedArea, cropState.name, {
        readFailed: copy.readFailed,
        cropFailed: copy.cropFailed,
        exportFailed: copy.exportFailed,
      });
      URL.revokeObjectURL(cropState.src);
      setCropState(null);
      await uploadFile(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.cropFailed);
      URL.revokeObjectURL(cropState.src);
      setCropState(null);
    }
  }

  async function uploadWithoutCrop() {
    if (!cropState) return;
    const file = cropState.original;
    URL.revokeObjectURL(cropState.src);
    setCropState(null);
    await uploadFile(file);
  }

  function cancelCrop() {
    if (cropState) URL.revokeObjectURL(cropState.src);
    setCropState(null);
  }

  function clear() {
    if (localPreview) URL.revokeObjectURL(localPreview);
    setLocalPreview(null);
    setPreviewName(null);
    setPreviewSize(null);
    setError("");
    setRemoteBroken(false);
    emit(null);
  }

  const onDrop = useCallback(
    (accepted: File[]) => {
      void onPicked(accepted[0]);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [defaultAspect, uploadFile],
  );

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    // Client validation (types + 10 MB) lives in onPicked / imageUploadError — keep accept
    // only on the native input so the OS picker filters, without dropzone swallowing rejects.
    multiple: false,
    disabled: uploading,
    noClick: true,
    noKeyboard: true,
  });

  /** One open per user gesture — avoids double native pickers from nested handlers. */
  function openPicker(e?: { stopPropagation?: () => void; preventDefault?: () => void }) {
    e?.stopPropagation?.();
    e?.preventDefault?.();
    if (uploading || openingRef.current) return;
    openingRef.current = true;
    open();
    window.setTimeout(() => {
      openingRef.current = false;
    }, 400);
  }

  const frameClass =
    preview === "square"
      ? "aspect-square w-full max-w-[9.5rem]"
      : preview === "wide"
        ? "aspect-[16/9] w-full"
        : preview === "portrait"
          ? "aspect-[4/5] w-full max-w-[12rem]"
          : "min-h-[7.5rem] w-full";

  const described = [describedBy, error ? errorId : null].filter(Boolean).join(" ") || undefined;

  const presets: Array<{ id: CropAspectPreset; label: string }> = [
    { id: "original", label: copy.aspectOriginal },
    { id: "1:1", label: copy.aspectSquare },
    { id: "4:5", label: copy.aspectPortrait },
    { id: "16:9", label: copy.aspectWide },
  ];

  const cropModal =
    cropState && portalReady
      ? createPortal(
          <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-label={copy.cropTitle}
              className="flex w-full max-w-lg flex-col gap-3 rounded-md border border-line bg-panel p-4 text-cream shadow-xl"
            >
              <p className="text-sm font-medium">{copy.cropTitle}</p>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={copy.aspectPresets}>
                {presets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={cropPreset === p.id}
                    onClick={() => {
                      setCropPreset(p.id);
                      setCrop({ x: 0, y: 0 });
                      setZoom(1);
                      setCroppedArea(null);
                    }}
                    className={cn(
                      "h-9 rounded-md border px-2.5 text-xs font-semibold transition",
                      cropPreset === p.id
                        ? "border-accent bg-accent/20 text-cream"
                        : "border-line-strong bg-ink/40 text-cream/80 hover:bg-white/5",
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="relative h-64 w-full overflow-hidden rounded-md bg-ink">
                <Cropper
                  image={cropState.src}
                  crop={crop}
                  zoom={zoom}
                  aspect={liveAspect}
                  onCropChange={setCrop}
                  onZoomChange={setZoom}
                  onCropComplete={(_, area) => setCroppedArea(area)}
                />
              </div>
              <label className="flex items-center gap-3 text-xs text-muted">
                {copy.zoom}
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="h-11 flex-1 accent-[var(--accent)] sm:pointer-fine:h-8"
                />
              </label>
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" onClick={cancelCrop}>
                  {copy.cancel}
                </Button>
                <Button type="button" variant="secondary" onClick={() => void uploadWithoutCrop()}>
                  {copy.useOriginal}
                </Button>
                <Button type="button" onClick={() => void confirmCrop()} disabled={!croppedArea}>
                  {copy.apply}
                </Button>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div className={cn("space-y-2", className)}>
      <FieldLabel htmlFor={inputId}>
        {label}
        {optional ? <span className="ml-1 font-normal text-muted">{copy.optional}</span> : null}
      </FieldLabel>

      {!displayUrl ? (
        <div
          {...getRootProps({
            className: cn(
              "group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-line-strong bg-ink/[0.02] px-4 text-center transition hover:border-accent/60 hover:bg-accent/[0.03]",
              frameClass,
              preview === "auto" && "py-10",
              isDragActive && "border-accent bg-accent/[0.06]",
            ),
            onClick: () => openPicker(),
          })}
        >
          <input
            {...getInputProps({
              id: inputId,
              accept: UPLOAD_ACCEPT,
              "aria-invalid": invalid ? true : undefined,
              "aria-describedby": described,
            })}
          />
          <ImagePlus className="h-7 w-7 text-muted transition group-hover:text-accent-bright" />
          <span className="text-sm text-muted">
            {isDragActive ? copy.dropHere : copy.dragOr}
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={uploading}
            onClick={(e) => openPicker(e)}
          >
            {copy.choose}
          </Button>
          <span className="text-xs text-muted">{copy.formats}</span>
        </div>
      ) : (
        <div className="overflow-hidden rounded-md border border-line bg-panel">
          <div
            {...getRootProps({
              className: cn(
                "relative flex cursor-pointer items-center justify-center bg-ink/[0.04]",
                frameClass,
                isDragActive && "ring-2 ring-accent/60",
              ),
              onClick: () => openPicker(),
            })}
          >
            <input
              {...getInputProps({
                id: inputId,
                accept: UPLOAD_ACCEPT,
                "aria-invalid": invalid ? true : undefined,
                "aria-describedby": described,
              })}
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={displayUrl}
              alt={previewName ?? copy.preview}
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
                <Loader2 className="h-6 w-6 animate-spin text-accent-bright" aria-hidden />
                <span className="sr-only">{copy.uploading}</span>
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
              onClick={(e) => openPicker(e)}
              disabled={uploading}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {copy.replace}
            </button>
            <button
              type="button"
              className="inline-flex h-11 w-11 items-center justify-center rounded text-muted transition hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50 sm:pointer-fine:h-8 sm:pointer-fine:w-8"
              onClick={clear}
              disabled={uploading}
              aria-label={copy.remove}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {hint ? <p className="text-xs leading-relaxed text-muted">{hint}</p> : null}
      {error ? (
        <p id={errorId} className="text-sm text-red-300" role="alert">
          {error}
        </p>
      ) : null}

      {cropModal}
    </div>
  );
}

/** @deprecated Prefer FileUpload — kept as an alias for existing admin imports. */
export { FileUpload as KrajeeFileInput };
