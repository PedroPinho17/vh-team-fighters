"use client";

import { FormEvent, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { BackupCodesPanel } from "@/components/admin/backup-codes-panel";
import { focusFirstInvalidField } from "@/lib/form-ux";

type Props = {
  twoFactorEnabled: boolean;
  /** Super Admin, Admin and Presidente must keep a second factor. */
  mandatory: boolean;
  sectionClassName: string;
};

type AuthErrorLike = { message?: string | null; status?: number; statusCode?: number };

export function twoFactorStatusText(twoFactorEnabled: boolean, mandatory: boolean): string {
  if (twoFactorEnabled) {
    return "Ativo: ao entrar com a palavra-passe é pedido o código da aplicação de autenticação.";
  }
  return mandatory
    ? "Sem aplicação de autenticação. Entraste com chave de acesso, que conta como segundo fator; se entrares com a palavra-passe, vais ter de configurar a aplicação."
    : "Não configurado. O segundo fator só é obrigatório para Super Admin, Admin e Presidente.";
}

export function ProfileTwoFactor({ twoFactorEnabled, mandatory, sectionClassName }: Props) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [hideSignal, setHideSignal] = useState(0);

  async function onGenerate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    if (!password) {
      setError("Introduz a tua palavra-passe.");
      requestAnimationFrame(() => focusFirstInvalidField(form));
      return;
    }
    setBusy(true);
    setError("");
    const { data, error: err } = await authClient.twoFactor.generateBackupCodes({ password });
    setBusy(false);
    if (err || !data) {
      const status = (err as AuthErrorLike | null)?.status ?? (err as AuthErrorLike | null)?.statusCode;
      setError(
        status === 429
          ? "Demasiadas tentativas. Espera alguns minutos."
          : "Palavra-passe incorreta ou não foi possível gerar os códigos.",
      );
      requestAnimationFrame(() => focusFirstInvalidField(form));
      return;
    }
    setHideSignal((n) => n + 1);
    setPassword("");
    setCodes(data.backupCodes);
  }

  return (
    <section className={sectionClassName} aria-labelledby="perfil-two-factor">
      <h2 id="perfil-two-factor" className="font-display text-2xl">
        Segundo fator
      </h2>
      <p className="text-sm text-muted" data-testid="two-factor-status">
        {twoFactorStatusText(twoFactorEnabled, mandatory)}
      </p>

      {twoFactorEnabled && codes ? (
        <div className="space-y-2">
          <p className="text-sm text-cream">
            Novos códigos de recuperação. Os anteriores deixaram de funcionar.
          </p>
          <BackupCodesPanel codes={codes} />
          <Button type="button" variant="secondary" onClick={() => { setCodes(null); setOpen(false); }}>
            Já guardei os códigos
          </Button>
        </div>
      ) : null}

      {twoFactorEnabled && !codes && !open ? (
        <Button type="button" variant="secondary" onClick={() => setOpen(true)}>
          Gerar novos códigos de recuperação
        </Button>
      ) : null}

      {twoFactorEnabled && !codes && open ? (
        <form onSubmit={onGenerate} className="space-y-3" noValidate>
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
              aria-describedby={error ? "perfil-2fa-password-err" : undefined}
            />
            <FieldError id="perfil-2fa-password-err">{error}</FieldError>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>
              {busy ? "A gerar..." : "Gerar códigos"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setOpen(false);
                setPassword("");
                setError("");
              }}
            >
              Cancelar
            </Button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
