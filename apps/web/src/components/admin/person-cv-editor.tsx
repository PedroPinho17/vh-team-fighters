"use client";

import { useId, useRef, useState } from "react";
import { adminFetch, uploadPdf } from "@/lib/admin-api";
import { confirmDanger } from "@/lib/admin-dialog";
import { ADMIN_AREA_TAGS, type SiteTag } from "@/lib/cache-tags";
import { formatPdfBytes, mediaKeyBasename } from "@/lib/people-form";
import { CV_ACCEPT, pdfUploadError } from "@/lib/upload";
import { Button } from "@/components/ui/button";
import { FieldError, FieldLabel } from "@/components/ui/field";

type RunFn = (
  mutation: () => Promise<unknown>,
  options: { tags: readonly SiteTag[]; kind?: "save" | "delete"; message?: string },
) => Promise<boolean>;

type PersonWithCv = {
  cvPdfKey?: string | null;
};

export function PersonCvEditor({
  personId,
  cvPdfKey,
  onCvKeyChange,
  saving,
  run,
  showError,
}: {
  personId: string;
  cvPdfKey: string | null;
  onCvKeyChange: (key: string | null) => void;
  saving: boolean;
  run: RunFn;
  showError: (message: string | null) => void;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [knownSize, setKnownSize] = useState<number | null>(null);
  const busy = saving || uploading;
  const fileName = mediaKeyBasename(cvPdfKey);

  async function onFileChange(file: File | null) {
    setError(null);
    if (!file) return;
    const invalid = pdfUploadError(file);
    if (invalid) {
      setError(invalid);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setUploading(true);
    try {
      const { key } = await uploadPdf(file, personId);
      const ok = await run(
        async () => {
          const person = await adminFetch<PersonWithCv>(
            `/api/admin/people/${personId}/cv/confirm`,
            { method: "POST", body: JSON.stringify({ key }) },
          );
          onCvKeyChange(person.cvPdfKey ?? key);
          setKnownSize(file.size);
        },
        { tags: ADMIN_AREA_TAGS.people, message: "CV atualizado." },
      );
      if (!ok) {
        /* toast already shown by run */
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Não foi possível enviar o PDF.";
      setError(message);
      showError(message);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function remove() {
    if (
      !(await confirmDanger({
        text: "Remover o CV em PDF deste perfil? Esta ação não se pode anular.",
      }))
    ) {
      return;
    }
    const ok = await run(
      async () => {
        await adminFetch(`/api/admin/people/${personId}/cv`, { method: "DELETE" });
        onCvKeyChange(null);
        setKnownSize(null);
      },
      { tags: ADMIN_AREA_TAGS.people, kind: "delete", message: "CV removido." },
    );
    if (ok) setError(null);
  }

  return (
    <section className="mt-6 space-y-3 border-t border-line pt-6" aria-labelledby="people-cv-title">
      <h3 id="people-cv-title" className="font-semibold text-cream">
        CV (PDF)
      </h3>

      {cvPdfKey ? (
        <div className="flex flex-col gap-3 border border-line bg-panel p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 text-sm text-cream">
            <p className="truncate font-medium">{fileName}</p>
            {knownSize != null ? (
              <p className="text-muted">{formatPdfBytes(knownSize)}</p>
            ) : (
              <p className="text-muted">PDF carregado</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
            >
              Substituir
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={busy}
              onClick={() => void remove()}
            >
              Remover
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted">Nenhum CV carregado.</p>
      )}

      <div className="grid gap-2">
        <FieldLabel htmlFor={inputId}>{cvPdfKey ? "Novo ficheiro PDF" : "Carregar PDF"}</FieldLabel>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={CV_ACCEPT}
          disabled={busy}
          className="block w-full text-sm text-cream file:mr-3 file:rounded-md file:border file:border-line-strong file:bg-field file:px-3 file:py-2 file:text-sm file:text-cream"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "people-cv-err" : "people-cv-hint"}
          onChange={(e) => void onFileChange(e.target.files?.[0] ?? null)}
        />
        <p id="people-cv-hint" className="text-xs text-muted">
          Só PDF, até 10 MB.
        </p>
        <FieldError id="people-cv-err">{error}</FieldError>
      </div>
    </section>
  );
}
