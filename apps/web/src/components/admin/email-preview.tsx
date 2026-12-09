"use client";

import { useEffect, useRef, useState } from "react";
import { adminFetch } from "@/lib/admin-api";
import { PREVIEW_WIDTH, type EmailPreview, type PreviewDevice } from "@/lib/emails";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { Button } from "@/components/ui/button";

/** Live server-side render of a draft (same renderer as the real emails), debounced. */
export function useEmailPreview(path: string | null, body: unknown, delayMs = 350) {
  const serialized = JSON.stringify(body ?? {});
  const debounced = useDebouncedValue(serialized, delayMs);
  const [preview, setPreview] = useState<EmailPreview | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    if (!path) return;
    const mine = ++seq.current;
    setLoading(true);
    adminFetch<EmailPreview>(path, { method: "POST", body: debounced })
      .then((out) => {
        if (mine !== seq.current) return;
        setPreview(out);
        setError("");
      })
      .catch((e) => {
        if (mine !== seq.current) return;
        setError(e instanceof Error ? e.message : "Não foi possível pré-visualizar o email.");
      })
      .finally(() => {
        if (mine === seq.current) setLoading(false);
      });
  }, [path, debounced]);

  return { preview, error, loading };
}

/**
 * «Computador» / «Telemóvel» preview. The email HTML is shown in a sandboxed iframe (no
 * scripts, no same-origin access), exactly as the API renders it for the real email.
 */
export function EmailPreviewPane({
  preview,
  loading,
  error,
  note,
}: {
  preview: EmailPreview | null;
  loading: boolean;
  error: string;
  note?: string;
}) {
  const [device, setDevice] = useState<PreviewDevice>("desktop");
  const [showText, setShowText] = useState(false);
  return (
    <section aria-labelledby="email-preview-title" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="email-preview-title" className="text-lg font-semibold">
          Pré-visualização
        </h2>
        <div className="flex gap-1" role="group" aria-label="Tamanho do ecrã">
          {(
            [
              ["desktop", "Computador"],
              ["mobile", "Telemóvel"],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={device === value ? "default" : "outline"}
              aria-pressed={device === value}
              onClick={() => setDevice(value)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
      {note && <p className="text-xs text-muted">{note}</p>}
      {error && (
        <p role="alert" className="border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-100">
          {error}
        </p>
      )}
      {!preview && !error && (
        <div className="h-96 animate-pulse rounded-md bg-panel-2" role="status" aria-label="A preparar a pré-visualização" />
      )}
      {preview && (
        <div className="space-y-2" aria-busy={loading}>
          <dl className="space-y-1 border border-line bg-panel p-3 text-sm">
            <div className="flex gap-2">
              <dt className="text-muted">Assunto:</dt>
              <dd className="font-semibold" data-testid="preview-subject">
                {preview.subject || "—"}
              </dd>
            </div>
            {preview.preheader && (
              <div className="flex gap-2">
                <dt className="text-muted">Pré-visualização:</dt>
                <dd>{preview.preheader}</dd>
              </div>
            )}
          </dl>
          <div className="overflow-x-auto rounded-md border border-line bg-[#f4f4f5] p-2">
            <iframe
              title="Pré-visualização do email"
              sandbox=""
              srcDoc={preview.html}
              data-device={device}
              style={{ width: PREVIEW_WIDTH[device], maxWidth: device === "desktop" ? "100%" : undefined }}
              className="mx-auto block h-[640px] border-0 bg-white"
            />
          </div>
          <Button type="button" variant="ghost" size="sm" aria-expanded={showText} onClick={() => setShowText((v) => !v)}>
            {showText ? "Esconder versão em texto simples" : "Ver versão em texto simples"}
          </Button>
          {showText && (
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap border border-line bg-panel p-3 text-xs text-cream">
              {preview.text}
            </pre>
          )}
        </div>
      )}
    </section>
  );
}
