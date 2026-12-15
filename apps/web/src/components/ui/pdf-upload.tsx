"use client";

import { useCallback, useId, useRef, useState } from "react";
import { useDropzone } from "react-dropzone";
import { ExternalLink, FileText, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { CV_ACCEPT, pdfUploadError } from "@/lib/upload";
import { FORM_FIELDS_COPY } from "@/lib/i18n/form-fields";
import { localize } from "@/lib/i18n/pack";
import type { PublicLocale } from "@/lib/locale";
import { FieldLabel } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { cn, mediaUrl } from "@/lib/utils";

export type PdfUploadProps = {
  label: string;
  /** Media key of the current PDF, or null when there is none. */
  value: string | null;
  /** Called with a PDF that passed the client checks (type, not empty, up to 10 MB). */
  onSelect: (file: File) => void | Promise<void>;
  /** Called when the admin removes the current PDF (the caller confirms and deletes). */
  onRemove: () => void | Promise<void>;
  /** True while the caller uploads or saves: blocks every control and shows the spinner. */
  busy?: boolean;
  /** Error from the caller's upload/save, shown like the client errors. */
  error?: string | null;
  /** Name and size to show for the current file (falls back to the key's file name). */
  fileName?: string | null;
  sizeLabel?: string | null;
  hint?: string;
  className?: string;
  locale?: PublicLocale;
  /** Address to open the current PDF; defaults to the media address of `value`. `null` hides the button. */
  href?: string | null;
  /** Field id (for the caller's error and focus helpers); generated when absent. */
  id?: string;
};

/**
 * PDF counterpart of FileUpload: same drop zone, button, loading, error and
 * replace/remove pattern, but for one PDF (no crop, no image preview) with a link to open it.
 */
export function PdfUpload({
  label,
  value,
  onSelect,
  onRemove,
  busy = false,
  error: externalError = null,
  fileName,
  sizeLabel,
  hint,
  className,
  locale = "pt",
  href,
  id,
}: PdfUploadProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-err`;
  const hintId = `${inputId}-hint`;
  const copy = localize(FORM_FIELDS_COPY.fileUpload, locale);
  const [clientError, setClientError] = useState("");
  const openingRef = useRef(false);
  const error = clientError || externalError || "";
  const url = href === undefined ? mediaUrl(value) : href;

  const onDrop = useCallback(
    (accepted: File[]) => {
      const file = accepted[0];
      if (!file) return;
      const invalid = pdfUploadError(file, {
        unsupported: copy.pdfUnsupported,
        empty: copy.empty,
        tooLarge: copy.pdfTooLarge,
      });
      if (invalid) {
        setClientError(invalid);
        return;
      }
      setClientError("");
      void onSelect(file);
    },
    [copy.empty, copy.pdfTooLarge, copy.pdfUnsupported, onSelect],
  );

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    multiple: false,
    disabled: busy,
    noClick: true,
    noKeyboard: true,
  });

  /** One open per gesture, so nested handlers never open two native pickers. */
  function openPicker(e?: { stopPropagation?: () => void; preventDefault?: () => void }) {
    e?.stopPropagation?.();
    e?.preventDefault?.();
    if (busy || openingRef.current) return;
    openingRef.current = true;
    open();
    window.setTimeout(() => {
      openingRef.current = false;
    }, 400);
  }

  const described = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("space-y-2", className)}>
      <FieldLabel htmlFor={inputId}>{label}</FieldLabel>

      <div
        {...getRootProps({
          className: cn(
            "relative rounded-md",
            isDragActive && "ring-2 ring-accent/60",
          ),
        })}
      >
        <input
          {...getInputProps({
            id: inputId,
            accept: CV_ACCEPT,
            "aria-invalid": error ? true : undefined,
            "aria-describedby": described,
          })}
        />

        {!value ? (
          <div
            className={cn(
              "group flex min-h-[7.5rem] w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-line-strong bg-ink/[0.02] px-4 py-8 text-center transition hover:border-accent/60 hover:bg-accent/[0.03]",
              isDragActive && "border-accent bg-accent/[0.06]",
            )}
            onClick={() => openPicker()}
          >
            <FileText className="h-7 w-7 text-muted transition group-hover:text-accent-bright" aria-hidden />
            <span className="text-sm text-muted">
              {isDragActive ? copy.dropHere : copy.dragOrPdf}
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={(e) => openPicker(e)}
            >
              {copy.choose}
            </Button>
            <span className="text-xs text-muted">{copy.formatsPdf}</span>
          </div>
        ) : (
          <div className="overflow-hidden rounded-md border border-line bg-panel">
            <div className="flex items-center gap-3 px-3 py-3">
              <FileText className="h-6 w-6 shrink-0 text-accent-bright" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-cream">
                  {fileName || value.split("/").pop()}
                </p>
                <p className="text-xs text-muted">{sizeLabel || copy.pdfLoaded}</p>
              </div>
              {busy ? (
                <span className="inline-flex items-center gap-2 text-xs text-muted" role="status">
                  <Loader2 className="h-4 w-4 animate-spin text-accent-bright" aria-hidden />
                  {copy.uploading}
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-line px-2.5 py-2">
              {url ? (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 items-center gap-1.5 rounded px-2 text-xs text-accent-bright transition hover:bg-white/5 hover:text-cream sm:pointer-fine:h-8"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  {copy.viewFile}
                </a>
              ) : null}
              <span className="flex-1" />
              <button
                type="button"
                className="inline-flex h-11 items-center gap-1.5 rounded px-2 text-xs text-muted transition hover:bg-white/5 hover:text-cream disabled:opacity-50 sm:pointer-fine:h-8"
                onClick={(e) => openPicker(e)}
                disabled={busy}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                {copy.replace}
              </button>
              <button
                type="button"
                className="inline-flex h-11 w-11 items-center justify-center rounded text-muted transition hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50 sm:pointer-fine:h-8 sm:pointer-fine:w-8"
                onClick={() => void onRemove()}
                disabled={busy}
                aria-label={copy.removePdf}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          </div>
        )}

        {busy && !value ? (
          <div className="absolute inset-0 flex items-center justify-center rounded-md bg-panel/80" role="status">
            <Loader2 className="h-6 w-6 animate-spin text-accent-bright" aria-hidden />
            <span className="sr-only">{copy.uploading}</span>
          </div>
        ) : null}
      </div>

      {hint ? (
        <p id={hintId} className="text-xs leading-relaxed text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm text-red-300" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
