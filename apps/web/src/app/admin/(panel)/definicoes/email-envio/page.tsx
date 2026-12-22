"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { isSuperAdmin } from "@vh/shared";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { normalizeRole } from "@/lib/roles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldLabel } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { AdminToast } from "@/components/admin/admin-toast";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { saveButtonState } from "@/lib/admin-feedback";
import { focusFirstInvalidField } from "@/lib/form-ux";
import { useBrand } from "@/components/brand-provider";

export type SmtpAdminView = {
  id: string;
  enabled: boolean;
  host: string | null;
  port: number | null;
  secure: boolean;
  username: string | null;
  fromName: string | null;
  fromAddress: string | null;
  passwordSet: boolean;
  passwordUnreadable: boolean;
  updatedAt: string | null;
  unsafeProductionSmtp: boolean;
  effectiveSource: "db" | "env";
};

type FormState = {
  enabled: boolean;
  host: string;
  port: string;
  secure: boolean;
  username: string;
  password: string;
  clearPassword: boolean;
  fromName: string;
  fromAddress: string;
};

function viewToForm(view: SmtpAdminView): FormState {
  return {
    enabled: view.enabled,
    host: view.host ?? "",
    port: view.port != null ? String(view.port) : "587",
    secure: view.secure,
    username: view.username ?? "",
    password: "",
    clearPassword: false,
    fromName: view.fromName ?? "",
    fromAddress: view.fromAddress ?? "",
  };
}

export default function AdminEmailEnvioPage() {
  const brand = useBrand();
  const { data: session, isPending } = authClient.useSession();
  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const allowed = isSuperAdmin(role);
  const { toast, dismiss, saving, run, showError } = useAdminSave();
  const [view, setView] = useState<SmtpAdminView | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [testing, setTesting] = useState(false);
  const [testMessage, setTestMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(
    null,
  );
  const [hideSignal, setHideSignal] = useState(0);

  const current = form ?? {};
  const { dirty, markClean } = useDirtyState(current);
  useUnsavedChangesWarning(dirty, saving || testing);
  const button = saveButtonState({
    saving,
    dirty,
    idleLabel: "Guardar email de envio",
  });

  useEffect(() => {
    if (!session || !allowed) return;
    adminFetch<SmtpAdminView>("/api/admin/smtp-settings")
      .then((row) => {
        setView(row);
        const next = viewToForm(row);
        setForm(next);
        markClean(next);
      })
      .catch((err) => showError(err instanceof Error ? err.message : null));
  }, [session, allowed, markClean, showError]);

  const passwordHint = useMemo(() => {
    if (!view) return "";
    if (view.passwordUnreadable) return SMTP_PASSWORD_UNREADABLE_UI;
    if (view.passwordSet && !form?.clearPassword) return "Palavra-passe guardada";
    return "Opcional. Em branco mantém a que está guardada.";
  }, [view, form?.clearPassword]);

  if (isPending) {
    return <p className="text-muted">A carregar...</p>;
  }

  if (!allowed) {
    return (
      <div className="mx-auto max-w-3xl space-y-4" data-testid="smtp-forbidden">
        <h1 className="font-display text-4xl sm:text-5xl">Email de envio</h1>
        <p className="text-muted">
          Só um Super Administrador pode gerir o servidor de email de saída.
        </p>
        <Link href="/admin/definicoes" className="text-sm font-semibold text-accent-bright underline">
          Voltar às definições
        </Link>
      </div>
    );
  }

  if (!form || !view) {
    return <p className="text-muted">A carregar...</p>;
  }

  function patch<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!form || !dirty || saving) return;
    const formEl = e.currentTarget;
    if (!formEl.checkValidity()) {
      formEl.reportValidity();
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    const portNum = form.port.trim() ? Number(form.port) : null;
    await run(
      async () => {
        const saved = await adminFetch<SmtpAdminView>("/api/admin/smtp-settings", {
          method: "PUT",
          body: JSON.stringify({
            enabled: form.enabled,
            host: form.host.trim() || null,
            port: portNum,
            secure: form.secure,
            username: form.username.trim() || null,
            fromName: form.fromName.trim() || null,
            fromAddress: form.fromAddress.trim() || null,
            password: form.clearPassword ? undefined : form.password || undefined,
            clearPassword: form.clearPassword || undefined,
          }),
        });
        setView(saved);
        const next = viewToForm(saved);
        setForm(next);
        markClean(next);
        setHideSignal((n) => n + 1);
        setTestMessage(null);
      },
      { tags: [] },
    );
  }

  async function onTest() {
    if (!form || testing || saving) return;
    setTesting(true);
    setTestMessage(null);
    try {
      const portNum = form.port.trim() ? Number(form.port) : null;
      const result = await adminFetch<{ ok: true; message: string }>(
        "/api/admin/smtp-settings/test",
        {
          method: "POST",
          body: JSON.stringify({
            enabled: form.enabled,
            host: form.host.trim() || null,
            port: portNum,
            secure: form.secure,
            username: form.username.trim() || null,
            fromName: form.fromName.trim() || null,
            fromAddress: form.fromAddress.trim() || null,
            password: form.password || undefined,
          }),
        },
      );
      setTestMessage({ tone: "ok", text: result.message });
    } catch (err) {
      setTestMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Não foi possível enviar o email de teste.",
      });
    } finally {
      setTesting(false);
    }
  }

  return (
    <>
      <form
        onSubmit={onSubmit}
        className="mx-auto max-w-3xl space-y-8"
        data-testid="smtp-settings-form"
      >
        <div>
          <p className="text-sm text-muted">
            <Link href="/admin/definicoes" className="underline hover:text-cream">
              Definições
            </Link>{" "}
            / Email de envio
          </p>
          <h1 className="mt-2 font-display text-4xl sm:text-5xl">Email de envio</h1>
          <p className="mt-2 text-sm text-muted">
            Servidor SMTP usado para repor palavras-passe, lembretes e outros emails do clube. Se
            estiver desligado ou incompleto, a aplicação usa os valores SMTP do ambiente.
          </p>
        </div>

        {view.unsafeProductionSmtp ? (
          <div
            role="alert"
            className="border border-amber-500/60 bg-amber-950/40 p-4 text-sm text-amber-100"
            data-testid="smtp-production-warning"
          >
            Em produção o servidor de email efectivo parece de desenvolvimento (localhost ou
            Mailpit). Os envios estão bloqueados até configurares um servidor real.
          </div>
        ) : null}

        {view.passwordUnreadable ? (
          <div
            role="alert"
            className="border border-amber-500/60 bg-amber-950/40 p-4 text-sm text-amber-100"
            data-testid="smtp-password-unreadable"
          >
            {SMTP_PASSWORD_UNREADABLE_UI}
          </div>
        ) : null}

        <div className="space-y-3 border border-line bg-panel p-5 text-cream">
          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => patch("enabled", e.target.checked)}
              className="size-4"
            />
            Usar estas definições em vez do ambiente
          </label>

          <FieldLabel htmlFor="smtp-host">Servidor (host)</FieldLabel>
          <Input
            id="smtp-host"
            value={form.host}
            onChange={(e) => patch("host", e.target.value)}
            placeholder="smtp.resend.com"
            autoComplete="off"
            aria-describedby="smtp-host-hint"
          />
          <p id="smtp-host-hint" className="-mt-1 text-xs text-muted">
            Ex.: smtp.resend.com ou smtp.gmail.com. Em desenvolvimento podes deixar o Mailpit do
            ambiente.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <FieldLabel htmlFor="smtp-port">Porta</FieldLabel>
              <Input
                id="smtp-port"
                type="number"
                inputMode="numeric"
                min={1}
                max={65535}
                value={form.port}
                onChange={(e) => patch("port", e.target.value)}
              />
            </div>
            <label className="flex items-end gap-3 pb-2 text-sm">
              <input
                type="checkbox"
                checked={form.secure}
                onChange={(e) => patch("secure", e.target.checked)}
                className="size-4"
              />
              Ligação segura (TLS implícito, tipicamente porta 465)
            </label>
          </div>

          <FieldLabel htmlFor="smtp-username">Utilizador</FieldLabel>
          <Input
            id="smtp-username"
            value={form.username}
            onChange={(e) => patch("username", e.target.value)}
            autoComplete="off"
          />

          <FieldLabel htmlFor="smtp-password">Palavra-passe</FieldLabel>
          <PasswordInput
            id="smtp-password"
            value={form.password}
            onChange={(e) => patch("password", e.target.value)}
            autoComplete="new-password"
            disabled={form.clearPassword}
            hideSignal={hideSignal}
            aria-describedby="smtp-password-hint"
            placeholder={view.passwordSet && !form.clearPassword ? "••••••••" : undefined}
          />
          <p id="smtp-password-hint" className="-mt-1 text-xs text-muted">
            {passwordHint} Com Gmail usa uma palavra-passe de aplicação e o remetente tem de ser a
            conta Gmail.
          </p>
          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={form.clearPassword}
              onChange={(e) => {
                patch("clearPassword", e.target.checked);
                if (e.target.checked) patch("password", "");
              }}
              className="size-4"
            />
            Remover a palavra-passe guardada
          </label>

          <FieldLabel htmlFor="smtp-fromName">Nome do remetente</FieldLabel>
          <Input
            id="smtp-fromName"
            value={form.fromName}
            onChange={(e) => patch("fromName", e.target.value)}
            maxLength={120}
            placeholder={brand.clubName}
          />

          <FieldLabel htmlFor="smtp-fromAddress">Email do remetente</FieldLabel>
          <Input
            id="smtp-fromAddress"
            type="email"
            value={form.fromAddress}
            onChange={(e) => patch("fromAddress", e.target.value)}
            maxLength={255}
            placeholder="noreply@vhteamfighters.pt"
            aria-describedby="smtp-from-hint"
          />
          <p id="smtp-from-hint" className="-mt-1 text-xs text-muted">
            Tem de ser um endereço aceite pelo teu fornecedor SMTP (no Gmail, a própria conta).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={button.disabled}>
            {button.label}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={testing || saving}
            aria-busy={testing}
            onClick={() => void onTest()}
            data-testid="smtp-test-button"
          >
            {testing ? "A enviar…" : "Enviar email de teste"}
          </Button>
          {testMessage ? (
            <p
              role="status"
              className={testMessage.tone === "ok" ? "text-sm text-cream" : "text-sm text-red-300"}
              data-testid="smtp-test-result"
            >
              {testMessage.text}
            </p>
          ) : null}
        </div>
      </form>
      <AdminToast toast={toast} onDismiss={dismiss} />
    </>
  );
}

const SMTP_PASSWORD_UNREADABLE_UI =
  "A palavra-passe guardada não pode ser lida. Volte a escrevê-la.";
