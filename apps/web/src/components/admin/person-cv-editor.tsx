"use client";

import { useState } from "react";
import { adminFetch, uploadPdf } from "@/lib/admin-api";
import { confirmDanger } from "@/lib/admin-dialog";
import { ADMIN_AREA_TAGS, type SiteTag } from "@/lib/cache-tags";
import { formatPdfBytes, mediaKeyBasename } from "@/lib/people-form";
import { PdfUpload } from "@/components/ui/pdf-upload";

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
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [knownSize, setKnownSize] = useState<number | null>(null);
  const busy = saving || uploading;

  async function onSelect(file: File) {
    setError(null);
    setUploading(true);
    try {
      const { key } = await uploadPdf(file, personId);
      await run(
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
    } catch (err) {
      const message = err instanceof Error ? err.message : "Não foi possível enviar o PDF.";
      setError(message);
      showError(message);
    } finally {
      setUploading(false);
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
      <PdfUpload
        label={cvPdfKey ? "Ficheiro do CV" : "Carregar CV em PDF"}
        value={cvPdfKey}
        fileName={mediaKeyBasename(cvPdfKey)}
        sizeLabel={knownSize != null ? formatPdfBytes(knownSize) : null}
        busy={busy}
        error={error}
        onSelect={onSelect}
        onRemove={remove}
        hint="Só PDF, até 10 MB."
      />
    </section>
  );
}
