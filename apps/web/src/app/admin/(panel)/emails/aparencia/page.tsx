"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { EmailLayoutInput } from "@vh/shared";
import { adminFetch, ApiError } from "@/lib/admin-api";
import { confirmDanger, toastSuccess } from "@/lib/admin-dialog";
import { EMAIL_LAYOUT_SAMPLE_NOTE, contrastLabel, type EmailLayoutView } from "@/lib/emails";
import { EmailImageField } from "@/components/admin/email-image-field";
import { EmailPreviewPane, useEmailPreview } from "@/components/admin/email-preview";
import { EmailsHeader, useEmailsAccess } from "@/components/admin/emails-tabs";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { Button } from "@/components/ui/button";
import { FieldHint, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const SELECT_CLASS =
  "h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

type LayoutForm = Record<
  Exclude<keyof EmailLayoutInput, "logoKey" | "headerImageKey" | "footerImageKey">,
  string
> & {
  logoKey: string | null;
  headerImageKey: string | null;
  footerImageKey: string | null;
};

function toForm(v: EmailLayoutView): LayoutForm {
  return {
    logoKey: v.logoKey,
    headerImageKey: v.headerImageKey,
    primaryColor: v.primaryColor,
    footerText: v.footerText ?? "",
    instagramUrl: v.instagramUrl ?? "",
    facebookUrl: v.facebookUrl ?? "",
    websiteUrl: v.websiteUrl ?? "",
    whatsappNumber: v.whatsappNumber ?? "",
    legalNote: v.legalNote ?? "",
    theme: v.theme,
    logoPosition: v.logoPosition,
    logoSize: v.logoSize,
    footerImageKey: v.footerImageKey,
    footerImagePosition: v.footerImagePosition,
    footerImageLinkUrl: v.footerImageLinkUrl ?? "",
    textAlign: v.textAlign,
    signature: v.signature,
  };
}

function apiErrors(e: unknown): string[] {
  if (e instanceof ApiError) {
    const body = e.body as { errors?: unknown } | undefined;
    if (body && Array.isArray(body.errors) && body.errors.length) return body.errors.map(String);
  }
  return [e instanceof Error ? e.message : "Não foi possível guardar."];
}

export default function AdminEmailLayoutPage() {
  const access = useEmailsAccess();
  const [view, setView] = useState<EmailLayoutView | null>(null);
  const [form, setForm] = useState<LayoutForm | null>(null);
  const [loadError, setLoadError] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const { dirty, markClean } = useDirtyState(form);
  useUnsavedChangesWarning(dirty, saving);

  const apply = useCallback(
    (v: EmailLayoutView) => {
      const next = toForm(v);
      setView(v);
      setForm(next);
      markClean(next);
    },
    [markClean],
  );

  const load = useCallback(async () => {
    setLoadError("");
    try {
      apply(await adminFetch<EmailLayoutView>("/api/admin/emails/layout"));
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Não foi possível carregar a aparência.");
    }
  }, [apply]);

  useEffect(() => {
    if (access.ready) void load();
  }, [access.ready, load]);

  const previewBody = useMemo(() => (form ? { layout: form } : null), [form]);
  const { preview, error: previewError, loading } = useEmailPreview(
    form ? "/api/admin/emails/layout/preview" : null,
    previewBody,
  );

  const set = (patch: Partial<LayoutForm>) => setForm((f) => (f ? { ...f, ...patch } : f));

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!form || !dirty || saving) return;
    setSaving(true);
    setErrors([]);
    try {
      apply(await adminFetch<EmailLayoutView>("/api/admin/emails/layout", { method: "PUT", body: JSON.stringify(form) }));
      void toastSuccess("Aparência dos emails guardada.", { link: false });
    } catch (err) {
      setErrors(apiErrors(err));
      requestAnimationFrame(() => document.getElementById("layout-errors")?.focus());
    } finally {
      setSaving(false);
    }
  }

  async function reset() {
    const ok = await confirmDanger({
      title: "Repor aparência original",
      text: "Os emails voltam ao tema claro, ao logótipo do site, à cor do clube, à assinatura predefinida e ao rodapé com os contactos do site. Continuar?",
      confirmText: "Repor original",
    });
    if (!ok) return;
    setSaving(true);
    try {
      apply(await adminFetch<EmailLayoutView>("/api/admin/emails/layout", { method: "DELETE" }));
      void toastSuccess("Aparência original reposta.", { link: false });
    } catch (err) {
      setErrors(apiErrors(err));
    } finally {
      setSaving(false);
    }
  }

  async function sendTest() {
    if (!form || testing) return;
    setTesting(true);
    setNotice("");
    try {
      const out = await adminFetch<{ sentTo: string }>("/api/admin/emails/layout/test", {
        method: "POST",
        body: JSON.stringify({ layout: form }),
      });
      setNotice(`Email de teste enviado para ${out.sentTo}, com «[TESTE]» no assunto.`);
    } catch (err) {
      setErrors(apiErrors(err));
    } finally {
      setTesting(false);
    }
  }

  if (access.pending) return <p className="text-muted">A carregar...</p>;
  if (!access.ready) return null;

  const contrast = form ? contrastLabel(form.primaryColor) : null;

  return (
    <div className="space-y-6">
      <EmailsHeader active="layout" />

      {loadError && (
        <div role="alert" className="flex flex-wrap items-center gap-3 border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-100">
          <span>{loadError}</span>
          <Button type="button" variant="secondary" size="sm" onClick={() => void load()}>
            Tentar outra vez
          </Button>
        </div>
      )}
      {!form && !loadError && <div className="h-96 animate-pulse rounded-md bg-panel-2" role="status" aria-label="A carregar a aparência" />}

      {form && view && (
        <form onSubmit={onSubmit} className="grid gap-8 xl:grid-cols-2" noValidate>
          <div className="space-y-6 border border-line bg-panel p-4 sm:p-5">
            <p className="text-sm text-muted">
              {view.customised ? "Aparência personalizada." : "Aparência original (tema claro profissional e contactos do site)."}
            </p>

            <div className="space-y-1">
              <FieldLabel htmlFor="layout-theme">Tema</FieldLabel>
              <select
                id="layout-theme"
                className={SELECT_CLASS}
                value={form.theme}
                aria-describedby="layout-theme-hint"
                onChange={(e) => set({ theme: e.target.value as LayoutForm["theme"] })}
              >
                <option value="light">Claro (fundo cinzento e cartão branco)</option>
                <option value="dark">Escuro</option>
              </select>
              <FieldHint id="layout-theme-hint">O tema escuro usa cores fixas; o claro é o aspeto profissional predefinido.</FieldHint>
            </div>

            <EmailImageField
              id="layout-logo"
              label="Logótipo"
              value={form.logoKey}
              fallbackKey={view.siteLogoKey}
              fallbackLabel="A usar o logótipo do site."
              hint="Aparece no topo de todos os emails. PNG ou JPEG funcionam em todos os clientes; WebP é convertido ao guardar (usa o endereço público do armazenamento)."
              onChange={(logoKey) => set({ logoKey })}
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <FieldLabel htmlFor="layout-logo-pos">Posição do logótipo</FieldLabel>
                <select
                  id="layout-logo-pos"
                  className={SELECT_CLASS}
                  value={form.logoPosition}
                  onChange={(e) => set({ logoPosition: e.target.value as LayoutForm["logoPosition"] })}
                >
                  <option value="left">Esquerda</option>
                  <option value="center">Centro</option>
                  <option value="right">Direita</option>
                </select>
              </div>
              <div className="space-y-1">
                <FieldLabel htmlFor="layout-logo-size">Tamanho do logótipo</FieldLabel>
                <select
                  id="layout-logo-size"
                  className={SELECT_CLASS}
                  value={form.logoSize}
                  onChange={(e) => set({ logoSize: e.target.value as LayoutForm["logoSize"] })}
                >
                  <option value="small">Pequeno</option>
                  <option value="medium">Médio</option>
                  <option value="large">Grande</option>
                </select>
              </div>
            </div>

            <EmailImageField
              id="layout-header"
              label="Imagem de cabeçalho (opcional)"
              value={form.headerImageKey}
              hint="Faixa larga por baixo do logótipo (600 píxeis de largura). Formatos modernos são convertidos para PNG ao guardar."
              onChange={(headerImageKey) => set({ headerImageKey })}
            />

            <div className="space-y-1">
              <FieldLabel htmlFor="layout-color" required>
                Cor principal
              </FieldLabel>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  aria-label="Escolher a cor principal"
                  value={/^#[0-9a-f]{6}$/i.test(form.primaryColor) ? form.primaryColor : "#e11d2e"}
                  onChange={(e) => set({ primaryColor: e.target.value })}
                  className="h-11 w-14 cursor-pointer rounded-md border border-line-strong bg-field p-1"
                />
                <Input
                  id="layout-color"
                  value={form.primaryColor}
                  maxLength={7}
                  className="max-w-36 font-mono"
                  aria-describedby="layout-color-hint"
                  aria-invalid={contrast ? !contrast.ok : undefined}
                  onChange={(e) => set({ primaryColor: e.target.value.trim() })}
                />
              </div>
              <p id="layout-color-hint" className={`text-xs ${contrast?.ok ? "text-muted" : "text-red-300"}`}>
                Usada nos botões, links e na barra do topo. {contrast?.text}
              </p>
            </div>

            <div className="space-y-1">
              <FieldLabel htmlFor="layout-align">Alinhamento do texto</FieldLabel>
              <select
                id="layout-align"
                className={SELECT_CLASS}
                value={form.textAlign}
                aria-describedby="layout-align-hint"
                onChange={(e) => set({ textAlign: e.target.value as LayoutForm["textAlign"] })}
              >
                <option value="left">Esquerda</option>
                <option value="center">Centro</option>
              </select>
              <FieldHint id="layout-align-hint">Títulos, parágrafos e assinatura no corpo do email.</FieldHint>
            </div>

            <div className="space-y-1">
              <FieldLabel htmlFor="layout-signature">Assinatura dos emails</FieldLabel>
              <Textarea
                id="layout-signature"
                rows={2}
                maxLength={500}
                value={form.signature}
                aria-describedby="layout-signature-hint"
                onChange={(e) => set({ signature: e.target.value })}
              />
              <FieldHint id="layout-signature-hint">Fica no fim do corpo de todos os emails (podes usar variáveis como {"{clube}"}).</FieldHint>
            </div>

            <div className="space-y-1">
              <FieldLabel htmlFor="layout-footer">Rodapé</FieldLabel>
              <Textarea
                id="layout-footer"
                rows={3}
                maxLength={500}
                value={form.footerText}
                aria-describedby="layout-footer-hint"
                onChange={(e) => set({ footerText: e.target.value })}
              />
              <FieldHint id="layout-footer-hint">Morada e contactos, por baixo do nome do clube.</FieldHint>
            </div>

            <EmailImageField
              id="layout-footer-image"
              label="Imagem do rodapé (opcional)"
              value={form.footerImageKey}
              hint="Selo ou patrocinador junto ao rodapé. PNG ou JPEG recomendados; WebP convertido ao guardar."
              onChange={(footerImageKey) => set({ footerImageKey })}
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <FieldLabel htmlFor="layout-footer-image-pos">Posição da imagem do rodapé</FieldLabel>
                <select
                  id="layout-footer-image-pos"
                  className={SELECT_CLASS}
                  value={form.footerImagePosition}
                  onChange={(e) => set({ footerImagePosition: e.target.value as LayoutForm["footerImagePosition"] })}
                >
                  <option value="left">Esquerda</option>
                  <option value="center">Centro</option>
                  <option value="right">Direita</option>
                </select>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <FieldLabel htmlFor="layout-footer-image-link">Ligação da imagem do rodapé (opcional)</FieldLabel>
                <Input
                  id="layout-footer-image-link"
                  type="url"
                  inputMode="url"
                  placeholder="https://…"
                  value={form.footerImageLinkUrl}
                  aria-describedby="layout-footer-image-link-hint"
                  onChange={(e) => set({ footerImageLinkUrl: e.target.value.trim() })}
                />
                <FieldHint id="layout-footer-image-link-hint">Abre ao clicar na imagem do rodapé.</FieldHint>
              </div>
            </div>

            <fieldset className="space-y-3">
              <legend className="text-sm font-semibold">Redes sociais (opcional)</legend>
              {(
                [
                  ["instagramUrl", "Instagram", "https://instagram.com/…"],
                  ["facebookUrl", "Facebook", "https://facebook.com/…"],
                  ["websiteUrl", "Site", "https://…"],
                ] as const
              ).map(([field, label, placeholder]) => (
                <div key={field} className="space-y-1">
                  <FieldLabel htmlFor={`layout-${field}`}>{label}</FieldLabel>
                  <Input
                    id={`layout-${field}`}
                    type="url"
                    inputMode="url"
                    placeholder={placeholder}
                    value={form[field]}
                    onChange={(e) => set({ [field]: e.target.value.trim() } as Partial<LayoutForm>)}
                  />
                </div>
              ))}
              <div className="space-y-1">
                <FieldLabel htmlFor="layout-whatsapp">WhatsApp</FieldLabel>
                <Input
                  id="layout-whatsapp"
                  type="tel"
                  inputMode="tel"
                  autoComplete="off"
                  placeholder="912 345 678"
                  value={form.whatsappNumber}
                  onChange={(e) => set({ whatsappNumber: e.target.value })}
                />
              </div>
            </fieldset>

            <div className="space-y-1">
              <FieldLabel htmlFor="layout-legal">Nota legal (opcional)</FieldLabel>
              <Textarea
                id="layout-legal"
                rows={2}
                maxLength={500}
                value={form.legalNote}
                aria-describedby="layout-legal-hint"
                onChange={(e) => set({ legalNote: e.target.value })}
              />
              <FieldHint id="layout-legal-hint">Por exemplo, porque é que a pessoa recebe este email.</FieldHint>
            </div>

            {errors.length > 0 && (
              <div id="layout-errors" tabIndex={-1} role="alert" className="space-y-1 border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-100">
                <p className="font-semibold">Não foi possível guardar:</p>
                <ul className="list-disc pl-5">
                  {errors.map((m) => (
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
              <Button type="button" variant="outline" disabled={!view.customised || saving} onClick={() => void reset()}>
                Repor original
              </Button>
            </div>
          </div>

          <div className="xl:sticky xl:top-4 xl:self-start">
            <EmailPreviewPane preview={preview} loading={loading} error={previewError} note={EMAIL_LAYOUT_SAMPLE_NOTE} />
          </div>
        </form>
      )}
    </div>
  );
}