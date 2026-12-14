"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { refreshAdminSession } from "@/lib/admin-profile";
import { Button, buttonVariants } from "@/components/ui/button";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { BackupCodesPanel } from "@/components/admin/backup-codes-panel";
import { focusFirstInvalidField } from "@/lib/form-ux";
import { SECOND_FACTOR_PATH } from "@/lib/second-factor";

/** How the code is asked at sign-in (GET /api/admin/me/auth-methods). */
export type TwoFactorMethod = "app" | "email" | null;

type Props = {
  twoFactorEnabled: boolean;
  method: TwoFactorMethod;
  /** Super Admin, Admin and Presidente must keep a second factor. */
  mandatory: boolean;
  sectionClassName: string;
  /** Reloads the profile's sign-in methods after the second factor is turned off. */
  onChanged?: () => void | Promise<void>;
};

type Form = "codes" | "disable" | null;

type AuthErrorLike = { message?: string | null; status?: number; statusCode?: number };

function statusOf(err: unknown): number | undefined {
  const e = err as AuthErrorLike | null | undefined;
  return e?.status ?? e?.statusCode;
}

export function twoFactorStatusText(twoFactorEnabled: boolean, mandatory: boolean, method: TwoFactorMethod = "app"): string {
  if (twoFactorEnabled) {
    return method === "email"
      ? "Ativo, por email: ao entrar com a palavra-passe recebes um código no email da conta."
      : "Ativo, por aplicação de autenticação: ao entrar com a palavra-passe é pedido o código da aplicação. Se não tiveres o telemóvel, podes pedir um código por email.";
  }
  return mandatory
    ? "Sem aplicação de autenticação nem código por email. Entraste com chave de acesso, que conta como segundo fator; se entrares com a palavra-passe, vais ter de configurar um."
    : "Não configurado. É opcional para o teu perfil (obrigatório só para Super Admin, Admin e Presidente), mas protege a conta se alguém souber a tua palavra-passe.";
}

export function disableErrorText(err: unknown): string {
  const status = statusOf(err);
  if (status === 429) return "Demasiadas tentativas. Espera alguns minutos.";
  if (status === 403) {
    return (err as AuthErrorLike).message || "O segundo fator é obrigatório para este perfil e não pode ser desligado.";
  }
  return "Palavra-passe incorreta ou não foi possível desativar o segundo fator.";
}

export function ProfileTwoFactor({ twoFactorEnabled, method, mandatory, sectionClassName, onChanged }: Props) {
  const [form, setForm] = useState<Form>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [notice, setNotice] = useState("");
  const [hideSignal, setHideSignal] = useState(0);
  const canDisable = twoFactorEnabled && !mandatory;

  function closeForm() {
    setForm(null);
    setPassword("");
    setError("");
  }

  function openForm(next: Exclude<Form, null>) {
    setNotice("");
    setError("");
    setPassword("");
    setForm(next);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !form) return;
    const el = e.currentTarget;
    if (!password) {
      setError("Introduz a tua palavra-passe.");
      requestAnimationFrame(() => focusFirstInvalidField(el));
      return;
    }
    setBusy(true);
    setError("");
    if (form === "codes") {
      const { data, error: err } = await authClient.twoFactor.generateBackupCodes({ password });
      setBusy(false);
      if (err || !data) {
        setError(
          statusOf(err) === 429
            ? "Demasiadas tentativas. Espera alguns minutos."
            : "Palavra-passe incorreta ou não foi possível gerar os códigos.",
        );
        requestAnimationFrame(() => focusFirstInvalidField(el));
        return;
      }
      setHideSignal((n) => n + 1);
      setPassword("");
      setCodes(data.backupCodes);
      return;
    }

    const { error: err } = await authClient.twoFactor.disable({ password });
    if (err) {
      setBusy(false);
      setError(disableErrorText(err));
      requestAnimationFrame(() => focusFirstInvalidField(el));
      return;
    }
    try {
      await adminFetch("/api/admin/me/two-factor/disabled", { method: "POST" });
    } catch {
      // Audit only: the second factor is already off.
    }
    try {
      await refreshAdminSession(authClient);
    } catch {
      // The panel reloads the session itself.
    }
    setHideSignal((n) => n + 1);
    closeForm();
    setBusy(false);
    setNotice("Segundo fator desativado. Ao entrar com a palavra-passe já não é pedido um código.");
    await onChanged?.();
  }

  const disabling = form === "disable";

  return (
    <section className={sectionClassName} aria-labelledby="perfil-two-factor">
      <h2 id="perfil-two-factor" className="font-display text-2xl">
        Segundo fator
      </h2>
      <p className="text-sm text-muted" data-testid="two-factor-status">
        {twoFactorStatusText(twoFactorEnabled, mandatory, method)}
      </p>
      {notice ? (
        <p className="text-sm text-cream" role="status">
          {notice}
        </p>
      ) : null}

      {twoFactorEnabled && codes ? (
        <div className="space-y-2">
          <p className="text-sm text-cream">
            Novos códigos de recuperação. Os anteriores deixaram de funcionar.
          </p>
          <BackupCodesPanel codes={codes} />
          <Button type="button" variant="secondary" onClick={() => { setCodes(null); closeForm(); }}>
            Já guardei os códigos
          </Button>
        </div>
      ) : null}

      {!twoFactorEnabled ? (
        <Link href={SECOND_FACTOR_PATH} className={buttonVariants({ variant: "secondary" })} data-testid="two-factor-enable">
          Ativar segundo fator
        </Link>
      ) : null}

      {twoFactorEnabled && !codes && !form ? (
        <div className="flex flex-wrap gap-2">
          {method === "app" ? (
            <Button type="button" variant="secondary" onClick={() => openForm("codes")}>
              Gerar novos códigos de recuperação
            </Button>
          ) : null}
          {canDisable ? (
            <Button type="button" variant="destructive" onClick={() => openForm("disable")} data-testid="two-factor-disable">
              Desativar segundo fator
            </Button>
          ) : null}
        </div>
      ) : null}

      {twoFactorEnabled && !codes && form ? (
        <form onSubmit={onSubmit} className="space-y-3" noValidate>
          <div className="space-y-2">
            <FieldLabel htmlFor="perfil-2fa-password" required>
              Palavra-passe atual
            </FieldLabel>
            <PasswordInput
              id="perfil-2fa-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              hideSignal={hideSignal}
              aria-invalid={error ? true : undefined}
              aria-describedby={[error ? "perfil-2fa-password-err" : null, disabling ? "perfil-2fa-password-hint" : null]
                .filter(Boolean)
                .join(" ") || undefined}
            />
            {disabling ? (
              <FieldHint id="perfil-2fa-password-hint">
                Depois de desativar, entras só com a palavra-passe ou com a chave de acesso.
              </FieldHint>
            ) : null}
            <FieldError id="perfil-2fa-password-err">{error}</FieldError>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant={disabling ? "destructive" : "default"} disabled={busy}>
              {disabling
                ? busy
                  ? "A desativar..."
                  : "Desativar segundo fator"
                : busy
                  ? "A gerar..."
                  : "Gerar códigos"}
            </Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={closeForm}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
