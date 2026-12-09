"use client";

import { FileUpload } from "@/components/ui/file-upload";
import { Button } from "@/components/ui/button";
import { mediaUrl } from "@/lib/utils";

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
  return (
    <div className="space-y-2">
      <FileUpload
        label={label}
        folder="branding"
        value={value}
        onChange={onChange}
        preview="auto"
        aspect={null}
        optional
        hint={hint}
      />
      <span id={id} className="sr-only" />
      {!value && fallbackKey ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <div className="flex h-16 w-28 items-center justify-center overflow-hidden rounded-md border border-line bg-white p-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mediaUrl(fallbackKey) ?? ""} alt="" className="max-h-full max-w-full object-contain" />
          </div>
          {fallbackLabel ? <p className="text-muted">{fallbackLabel}</p> : null}
        </div>
      ) : null}
      {value && fallbackKey !== undefined ? (
        <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
          Usar o logótipo do site
        </Button>
      ) : null}
    </div>
  );
}
