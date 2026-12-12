"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { focusFirstInvalidField } from "@/lib/form-ux";
import { normalizeBackupCode, normalizeTotpCode } from "@/lib/second-factor";
import { cn } from "@/lib/utils";

type AuthErrorLike = { message?: string | null; status?: number; statusCode?: number; code?: string | null };

type Props = {
  /** Called once the code is accepted and the session exists. */
  onVerified: () => Promise<void> | void;
  /** Back to email and password (the pending sign-in is dropped). */
  onCancel: () => void;
};

/** pt-PT message for a refused code. */
export function mapSecondFactorError(err: AuthErrorLike, backup: boolean): string {
  const status = err.status ?? err.statusCode;
  const message = (err.message ?? "").trim();
  if (status === 429 || /too many|rate.?limit/i.test(message)) {
    return "Demasiadas tentativas. Espera alguns minutos antes de tentar de novo.";
  }
  if (/failed to fetch|networkerror|network error|load failed/i.test(message)) {
    return "Sem ligação ao servidor.";
  }
  if (/expired|expirad|cookie|two factor|two-factor/i.test(message) && status === 401) {
    return "O início de sessão expirou. Volta atrás e introduz de novo a palavra-passe.";
  }
  return backup
    ? "Código de recuperação inválido ou já usado."
    : "Código inválido ou expirado. Confirma a hora do telemóvel e tenta outra vez.";
}

export function LoginTwoFactorStep({ onVerified, onCancel }: Props) {
  const [backup, setBackup] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, [backup]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    const form = e.currentTarget;
    const value = backup ? normalizeBackupCode(code) : normalizeTotpCode(code);
    if (backup ? value.length < 6 : value.length !== 6) {
      setError(backup ? "Introduz um código de recuperação." : "Introduz os 6 dígitos da aplicação.");
      requestAnimationFrame(() => focusFirstInvalidField(form));
      return;
    }
    setLoading(true);
    setError("");
    const { error: err } = backup
      ? await authClient.twoFactor.verifyBackupCode({ code: value })
      : await authClient.twoFactor.verifyTotp({ code: value });
    if (err) {
      setLoading(false);
      setError(mapSecondFactorError(err as AuthErrorLike, backup));
      requestAnimationFrame(() => focusFirstInvalidField(form));
      return;
    }
    await onVerified();
    setLoading(false);
  }

  const fieldId = backup ? "backupCode" : "totpCode";

  return (
    <form
      onSubmit={onSubmit}
      className="w-full max-w-[420px] space-y-5"
      noValidate
      data-testid="login-two-factor"
    >
      <div>
        <h1 className="font-display text-[44px] leading-none tracking-wide text-cream uppercase">
          Segundo fator
        </h1>
        <p className="mt-2 text-sm text-muted">
          {backup
            ? "Introduz um dos códigos de recuperação que guardaste. Cada código só funciona uma vez."
            : "Abre a aplicação de autenticação no telemóvel e introduz o código de 6 dígitos."}
        </p>
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor={fieldId} className="text-cream" required>
          {backup ? "Código de recuperação" : "Código de 6 dígitos"}
        </FieldLabel>
        <Input
          ref={inputRef}
          id={fieldId}
          name={fieldId}
          type="text"
          inputMode={backup ? "text" : "numeric"}
          autoComplete="one-time-code"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={backup ? 32 : 6}
          placeholder={backup ? "xxxxx-xxxxx" : "000000"}
          value={code}
          onChange={(e) =>
            setCode(backup ? normalizeBackupCode(e.target.value) : normalizeTotpCode(e.target.value))
          }
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={[error ? `${fieldId}-err` : null, `${fieldId}-hint`].filter(Boolean).join(" ")}
          className={cn(
            "h-12 rounded-lg border-line-strong bg-field text-cream tracking-[0.3em]",
            error && "border-accent focus-visible:border-accent",
          )}
          data-testid="login-two-factor-code"
        />
        <FieldHint id={`${fieldId}-hint`}>
          {backup
            ? "Sem acesso à aplicação nem aos códigos? Pede a um Super Admin para repor o segundo fator."
            : "O código muda a cada 30 segundos."}
        </FieldHint>
        <FieldError id={`${fieldId}-err`}>{error}</FieldError>
      </div>

      <Button
        type="submit"
        disabled={loading}
        className="relative h-[52px] w-full text-base"
        data-testid="login-two-factor-submit"
      >
        <span className={cn(loading && "invisible")}>Confirmar</span>
        {loading ? <Loader2 className="absolute inset-0 m-auto h-5 w-5 animate-spin" aria-hidden /> : null}
        <span className="sr-only">{loading ? "A confirmar..." : null}</span>
      </Button>

      <div className="flex flex-col gap-1 text-sm sm:flex-row sm:justify-between">
        <button
          type="button"
          className="inline-flex min-h-11 items-center text-accent-bright hover:text-cream"
          onClick={() => {
            setBackup((b) => !b);
            setCode("");
            setError("");
          }}
          data-testid="login-two-factor-toggle"
        >
          {backup ? "Usar a aplicação de autenticação" : "Usar um código de recuperação"}
        </button>
        <button
          type="button"
          className="inline-flex min-h-11 items-center text-muted hover:text-cream"
          onClick={onCancel}
        >
          Voltar
        </button>
      </div>
    </form>
  );
}
