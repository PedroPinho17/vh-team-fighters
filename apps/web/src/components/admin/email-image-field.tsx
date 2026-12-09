"use client";

import { useState } from "react";
import { uploadImage } from "@/lib/admin-api";
import { UPLOAD_ACCEPT } from "@/lib/upload";
import { mediaUrl } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { FieldHint, FieldLabel } from "@/components/ui/field";

/** One image of the email look (logo, header): upload, preview, remove / fall back. */
export function EmailImageField({
  id,
  label,
  value,
  fallbackKey,
  fallbackLabel,
  hint,
  onChange,
}: {
  id: string;
  label: string;
  value: string | null;
  /** Shown (and used) while value is empty, e.g. the site logo. */
  fallbackKey?: string | null;
  fallbackLabel?: string;
  hint?: string;
  onChange: (key: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const shown = value ?? fallbackKey ?? null;

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const { key } = await uploadImage(file, "branding");
      onChange(key);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível carregar a imagem.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-20 w-40 items-center justify-center overflow-hidden rounded-md border border-line bg-white p-1">
          {shown ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mediaUrl(shown) ?? ""} alt="" className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="text-xs text-zinc-500">Sem imagem</span>
          )}
        </div>
        <div className="space-y-1 text-sm">
          {!value && fallbackLabel && <p className="text-muted">{fallbackLabel}</p>}
          <input
            id={id}
            type="file"
            accept={UPLOAD_ACCEPT}
            disabled={busy}
            aria-describedby={hint ? `${id}-hint` : undefined}
            onChange={(e) => void onFile(e.target.files?.[0])}
            className="block w-full text-sm text-muted file:mr-3 file:rounded-md file:border file:border-line-strong file:bg-panel-2 file:px-3 file:py-2 file:text-cream"
          />
          {value && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
              {fallbackKey !== undefined ? "Usar o logótipo do site" : "Remover imagem"}
            </Button>
          )}
        </div>
      </div>
      {busy && <p className="text-xs text-muted" role="status">A carregar a imagem…</p>}
      {error && (
        <p className="text-sm text-red-300" role="alert">
          {error}
        </p>
      )}
      <FieldHint id={`${id}-hint`}>{hint}</FieldHint>
    </div>
  );
}
