"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Loader2, Mail } from "lucide-react";
import { TWO_FACTOR_EMAIL_CODE_MINUTES } from "@vh/shared";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { focusFirstInvalidField } from "@/lib/form-ux";
import {
  emailCodeErrorText,
  normalizeBackupCode,
  normalizeTotpCode,
  sendEmailCodeErrorText,
} from "@/lib/second-factor";
import { cn } from "@/lib/utils";

type AuthErrorLike = { message?: string | null; status?: number; statusCode?: number; code?: string | null };

/** How the second factor is given: app code (TOTP), emailed code or a backup code. */
export type SecondFactorMode = "app" | "email" | "backup";

type Props = {
  /**
   * Methods from the sign-in response: «totp» only when the authenticator app was confirmed,
   * «otp» when codes can be emailed. Null/absent = unknown (old behaviour: app first).
   */
  methods?: readonly string[] | null;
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

const COPY: Record<SecondFactorMode, { intro: string; label: string; hint: string; field: string }> = {
  app: {
    intro: "Abre a aplicação de autenticação no telemóvel e introduz o código de 6 dígitos.",
    label: "Código de 6 dígitos",
    hint: "O código muda a cada 30 segundos.",
    field: "totpCode",
  },
  email: {
    intro: "Enviámos um código de 6 dígitos para o email da tua conta.",
    label: "Código do email",
    hint: `O código é válido durante ${TWO_FACTOR_EMAIL_CODE_MINUTES} minutos e só funciona uma vez. Não chegou? Vê no spam ou pede outro.`,
    field: "emailCode",
  },
  backup: {
    intro: "Introduz um dos códigos de recuperação que guardaste. Cada código só funciona uma vez.",
    label: "Código de recuperação",
    hint: "Sem acesso à aplicação, ao email nem aos códigos? Pede a um Super Admin para repor o segundo fator.",
    field: "backupCode",
  },
};

const LINK = "inline-flex min-h-11 items-center text-left text-accent-bright hover:text-cream disabled:opacity-60";

/** Starting mode: the app when the account has one, else the email code. */
export function initialSecondFactorMode(methods: readonly string[] | null | undefined): SecondFactorMode {
  if (!methods) return "app";
  if (methods.includes("totp")) return "app";
  return methods.includes("otp") ? "email" : "backup";
}

export function LoginTwoFactorStep({ methods, onVerified, onCancel }: Props) {
  const hasApp = !methods || methods.includes("totp");
  const canEmail = !methods || methods.includes("otp");
  // Backup codes come with the app setup: an account set up by email never got any.
  const hasBackup = hasApp || !canEmail;
  const [mode, setMode] = useState<SecondFactorMode>(() => initialSecondFactorMode(methods));
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const backup = mode === "backup";
  const copy = COPY[mode];

  useEffect(() => {
    inputRef.current?.focus();
  }, [mode]);

  // Account without the app: email the code straight away (once, also under StrictMode).
  const autoSent = useRef(false);
  useEffect(() => {
    if (autoSent.current || initialSecondFactorMode(methods) !== "email") return;
    autoSent.current = true;
    void sendEmailCode(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function switchTo(next: SecondFactorMode) {
    setMode(next);
    setCode("");
    setError("");
    setNotice("");
  }

  /** Emails a new code; switches to the email mode when it was sent. */
  async function sendEmailCode(initial = false) {
    if (sending) return;
    setSending(true);
    setError("");
    setNotice("");
    const { error: err } = await authClient.twoFactor.sendOtp();
    setSending(false);
    if (err) {
      setError(sendEmailCodeErrorText(err as AuthErrorLike));
      return;
    }
    if (mode !== "email") switchTo("email");
    setNotice(mode === "email" && !initial ? "Enviámos um código novo. Usa o mais recente." : "");
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    const form = e.currentTarget;
    const value = backup ? normalizeBackupCode(code) : normalizeTotpCode(code);
    if (backup ? value.length < 6 : value.length !== 6) {
      setError(
        backup
          ? "Introduz um código de recuperação."
          : mode === "email"
            ? "Introduz os 6 dígitos do email."
            : "Introduz os 6 dígitos da aplicação.",
      );
      requestAnimationFrame(() => focusFirstInvalidField(form));
      return;
    }
    setLoading(true);
    setError("");
    setNotice("");
    const { error: err } =
      mode === "backup"
        ? await authClient.twoFactor.verifyBackupCode({ code: value })
        : mode === "email"
          ? await authClient.twoFactor.verifyOtp({ code: value })
          : await authClient.twoFactor.verifyTotp({ code: value });
    if (err) {
      setLoading(false);
      setError(
        mode === "email"
          ? emailCodeErrorText(err as AuthErrorLike)
          : mapSecondFactorError(err as AuthErrorLike, backup),
      );
      requestAnimationFrame(() => focusFirstInvalidField(form));
      return;
    }
    await onVerified();
    setLoading(false);
  }

  const fieldId = copy.field;

  return (
    <form
      onSubmit={onSubmit}
      className="w-full max-w-[420px] space-y-5"
      noValidate
      data-testid="login-two-factor"
      data-mode={mode}
    >
      <div>
        <h1 className="font-display text-[44px] leading-none tracking-wide text-cream uppercase">
          Segundo fator
        </h1>
        <p className="mt-2 text-sm text-muted">{copy.intro}</p>
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor={fieldId} className="text-cream" required>
          {copy.label}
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
        <FieldHint id={`${fieldId}-hint`}>{copy.hint}</FieldHint>
        <FieldError id={`${fieldId}-err`}>{error}</FieldError>
        {notice ? (
          <p className="text-sm text-cream/80" role="status" data-testid="login-two-factor-notice">
            {notice}
          </p>
        ) : null}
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

      {mode === "app" && canEmail ? (
        <Button
          type="button"
          variant="secondary"
          className="h-11 w-full gap-2"
          disabled={sending}
          onClick={() => void sendEmailCode()}
          data-testid="login-two-factor-email"
        >
          <Mail className="h-4 w-4" aria-hidden />
          {sending ? "A enviar..." : "Receber código por email"}
        </Button>
      ) : null}

      <div className="flex flex-col gap-1 text-sm sm:flex-row sm:flex-wrap sm:justify-between sm:gap-x-4">
        {mode === "email" && canEmail ? (
          <button
            type="button"
            className={LINK}
            disabled={sending}
            onClick={() => void sendEmailCode()}
            data-testid="login-two-factor-resend"
          >
            {sending ? "A enviar..." : "Enviar outro código"}
          </button>
        ) : null}
        {mode !== "app" && hasApp ? (
          <button type="button" className={LINK} onClick={() => switchTo("app")}>
            Usar a aplicação de autenticação
          </button>
        ) : null}
        {mode !== "backup" && hasBackup ? (
          <button
            type="button"
            className={LINK}
            onClick={() => switchTo("backup")}
            data-testid="login-two-factor-toggle"
          >
            Usar um código de recuperação
          </button>
        ) : null}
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
