"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { adminFetch, ApiError } from "@/lib/admin-api";
import { confirm, confirmDanger, toastSuccess } from "@/lib/admin-dialog";
import { ADMIN_DISCARD_CONFIRM } from "@/lib/admin-feedback";
import {
  contentForApi,
  lastEditLabel,
  sameContent,
  withIds,
  type EmailTemplateDetail,
} from "@/lib/emails";
import { EmailContentEditor, type EmailEditorContent } from "@/components/admin/email-content-editor";
import { EmailPreviewPane, useEmailPreview } from "@/components/admin/email-preview";
import { EmailsHeader, useEmailsAccess } from "@/components/admin/emails-tabs";
import { useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { Button } from "@/components/ui/button";

function toEditor(detail: EmailTemplateDetail): EmailEditorContent {
  return { ...detail.content, blocks: withIds(detail.content.blocks) };
}

/** Errors from a 400: the API sends { message, errors[] } in pt-PT. */
function apiErrors(e: unknown): string[] {
  if (e instanceof ApiError) {
    const body = e.body as { errors?: unknown } | undefined;
    if (body && Array.isArray(body.errors) && body.errors.length) return body.errors.map(String);
  }
  return [e instanceof Error ? e.message : "Não foi possível guardar."];
}

export default function AdminEmailTemplatePage() {
  const access = useEmailsAccess();
  const router = useRouter();
  const params = useParams<{ key: string }>();
  const key = params.key;

  const [detail, setDetail] = useState<EmailTemplateDetail | null>(null);
  const [loadError, setLoadError] = useState("");
  const [content, setContent] = useState<EmailEditorContent | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState("");

  const apply = useCallback((d: EmailTemplateDetail) => {
    setDetail(d);
    setContent(toEditor(d));
    setEnabled(d.enabled);
  }, []);

  const load = useCallback(async () => {
    setLoadError("");
    try {
      apply(await adminFetch<EmailTemplateDetail>(`/api/admin/emails/templates/${encodeURIComponent(key)}`));
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Não foi possível carregar este email.");
    }
  }, [apply, key]);

  useEffect(() => {
    if (access.ready) void load();
  }, [access.ready, load]);

  const dirty = Boolean(
    detail && content && (!sameContent(content, detail.content) || enabled !== detail.enabled),
  );
  useUnsavedChangesWarning(dirty, saving);

  const previewBody = useMemo(() => (content ? { content: contentForApi(content) } : null), [content]);
  const { preview, error: previewError, loading } = useEmailPreview(
    detail && content ? `/api/admin/emails/templates/${encodeURIComponent(key)}/preview` : null,
    previewBody,
  );

  async function leave() {
    if (dirty && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    router.push("/admin/emails");
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!content || !dirty || saving) return;
    setSaving(true);
    setErrors([]);
    try {
      const saved = await adminFetch<EmailTemplateDetail>(`/api/admin/emails/templates/${encodeURIComponent(key)}`, {
        method: "PUT",
        body: JSON.stringify({ ...contentForApi(content), enabled }),
      });
      apply(saved);
      void toastSuccess("Email guardado.", { link: false });
    } catch (err) {
      setErrors(apiErrors(err));
      requestAnimationFrame(() => document.getElementById("email-errors")?.focus());
    } finally {
      setSaving(false);
    }
  }

  async function reset() {
    if (!detail) return;
    const ok = await confirmDanger({
      title: "Repor original",
      text: `O email «${detail.label}» volta ao texto original e as tuas alterações perdem-se. Continuar?`,
      confirmText: "Repor original",
    });
    if (!ok) return;
    setSaving(true);
    setErrors([]);
    try {
      apply(await adminFetch<EmailTemplateDetail>(`/api/admin/emails/templates/${encodeURIComponent(key)}`, { method: "DELETE" }));
      void toastSuccess("O email voltou ao texto original.", { link: false });
    } catch (err) {
      setErrors(apiErrors(err));
    } finally {
      setSaving(false);
    }
  }

  async function sendTest() {
    if (!content || testing) return;
    setTesting(true);
    setNotice("");
    try {
      const out = await adminFetch<{ sentTo: string }>(`/api/admin/emails/templates/${encodeURIComponent(key)}/test`, {
        method: "POST",
        body: JSON.stringify({ content: contentForApi(content) }),
      });
      setNotice(`Email de teste enviado para ${out.sentTo}, com «[TESTE]» no assunto e dados de exemplo.`);
    } catch (err) {
      setNotice("");
      setErrors(apiErrors(err));
    } finally {
      setTesting(false);
    }
  }

  if (access.pending) return <p className="text-muted">A carregar...</p>;
  if (!access.ready) return null;

  return (
    <div className="space-y-6">
      <EmailsHeader active="templates" />

      <div>
        <Button type="button" variant="ghost" size="sm" onClick={() => void leave()}>
          ← Todos os emails
        </Button>
      </div>

      {loadError && (
        <div role="alert" className="flex flex-wrap items-center gap-3 border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-100">
          <span>{loadError}</span>
          <Button type="button" variant="secondary" size="sm" onClick={() => void load()}>
            Tentar outra vez
          </Button>
          <Link href="/admin/emails" className="underline">
            Voltar à lista
          </Link>
        </div>
      )}

      {!detail && !loadError && <div className="h-96 animate-pulse rounded-md bg-panel-2" role="status" aria-label="A carregar o email" />}

      {detail && content && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold">{detail.label}</h2>
              <p className="text-sm text-muted">{detail.description}</p>
              <p className="mt-1 text-xs text-muted">
                <span className={detail.customised ? "text-accent-bright" : undefined}>
                  {detail.customised ? "Personalizado" : "Original"}
                </span>{" "}
                · {lastEditLabel(detail)}
              </p>
            </div>
          </div>

          <form onSubmit={onSubmit} className="grid gap-8 xl:grid-cols-2" noValidate>
            <div className="space-y-6 border border-line bg-panel p-4 sm:p-5">
              {detail.optional && (
                <label className="flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 accent-[var(--accent)]"
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                  />
                  <span>
                    <span className="font-semibold">Enviar este email</span>
                    <span className="block text-muted">
                      Desligado, o email deixa de ser enviado (os pagamentos continuam registados).
                    </span>
                  </span>
                </label>
              )}

              <EmailContentEditor
                content={content}
                onChange={setContent}
                variables={detail.variables}
                required={detail.required}
              />

              {errors.length > 0 && (
                <div id="email-errors" tabIndex={-1} role="alert" className="space-y-1 border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-100">
                  <p className="font-semibold">Não foi possível guardar:</p>
                  <ul className="list-disc pl-5">
                    {errors.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}
              {errors.length === 0 && preview && preview.errors.length > 0 && (
                <div role="status" className="space-y-1 border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-100">
                  <p className="font-semibold">Por corrigir antes de guardar:</p>
                  <ul className="list-disc pl-5">
                    {preview.errors.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}
              {notice && (
                <p role="status" className="border border-emerald-400/40 bg-emerald-500/10 p-3 text-sm text-emerald-100">
                  {notice}
                </p>
              )}

              <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                <Button type="submit" disabled={!dirty || saving}>
                  {saving ? "A guardar…" : "Guardar"}
                </Button>
                <Button type="button" variant="secondary" disabled={testing} onClick={() => void sendTest()}>
                  {testing ? "A enviar…" : "Enviar teste para mim"}
                </Button>
                <Button type="button" variant="outline" disabled={!detail.customised || saving} onClick={() => void reset()}>
                  Repor original
                </Button>
              </div>
            </div>

            <div className="xl:sticky xl:top-4 xl:self-start">
              <EmailPreviewPane
                preview={preview}
                loading={loading}
                error={previewError}
                note="Dados de exemplo. O email real usa os dados de cada pessoa."
              />
            </div>
          </form>
        </>
      )}
    </div>
  );
}
