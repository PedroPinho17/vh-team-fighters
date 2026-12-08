"use client";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { AdminDocumentTitle } from "@/components/admin/admin-document-title";
import { resetPasswordWithToken } from "@/lib/auth-password-reset";
import { focusFirstInvalidField } from "@/lib/form-ux";
import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_TOKEN_INVALID_MESSAGE,
  passwordStrength,
  passwordStrengthLabel,
  passwordsMatch,
  validatePasswordChange,
} from "@/lib/password-ux";

function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const tokenError = params.get("error");

  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ next?: string; confirm?: string }>({});
  const [formError, setFormError] = useState(
    tokenError || !token ? PASSWORD_TOKEN_INVALID_MESSAGE : "",
  );
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [hideSignal, setHideSignal] = useState(0);

  const strength = useMemo(() => passwordStrength(next), [next]);
  const matchOk = passwordsMatch(next, confirm);
  const invalidToken = Boolean(tokenError) || !token;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading || invalidToken) return;
    const errors = validatePasswordChange({ next, confirm, requireCurrent: false });
    setFieldErrors({ next: errors.next, confirm: errors.confirm });
    if (errors.next || errors.confirm) {
      requestAnimationFrame(() => focusFirstInvalidField(e.currentTarget));
      return;
    }
    setLoading(true);
    setFormError("");
    try {
      const { error: err } = await resetPasswordWithToken(next, token);
      if (err) {
        const code = err.code ?? "";
        if (code === "INVALID_TOKEN" || /token|expir/i.test(err.message ?? "")) {
          setFormError(PASSWORD_TOKEN_INVALID_MESSAGE);
        } else {
          setFormError(err.message ?? "Não foi possível repor a palavra-passe.");
        }
        return;
      }
      setHideSignal((n) => n + 1);
      setNext("");
      setConfirm("");
      setDone(true);
    } catch {
      setFormError("Não foi possível repor a palavra-passe.");
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div className="w-full max-w-md space-y-4 rounded-xl border border-line bg-panel p-5 sm:p-7 text-center shadow-2xl">
        <h1 className="font-display text-3xl text-cream">Palavra-passe atualizada</h1>
        <p className="text-sm text-muted">Já podes iniciar sessão com a nova palavra-passe.</p>
        <Button
          type="button"
          className="w-full"
          onClick={() => {
            router.replace("/admin/login");
            router.refresh();
          }}
        >
          Ir para o início de sessão
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="w-full max-w-md space-y-4 rounded-xl border border-line bg-panel p-5 shadow-2xl sm:p-7"
      noValidate
    >
      <h1 className="font-display text-3xl tracking-wide text-cream">Nova palavra-passe</h1>
      <p className="text-sm text-muted">
        Escolhe uma palavra-passe com pelo menos {PASSWORD_MIN_LENGTH} caracteres.
      </p>
      {invalidToken ? (
        <p className="text-sm text-red-300" role="alert">
          {PASSWORD_TOKEN_INVALID_MESSAGE}{" "}
          <Link href="/admin/forgot-password" className="underline hover:text-cream">
            Pedir nova ligação
          </Link>
        </p>
      ) : (
        <>
          <div className="space-y-2">
            <FieldLabel htmlFor="reset-new" required>
              Nova palavra-passe
            </FieldLabel>
            <PasswordInput
              id="reset-new"
              name="newPassword"
              autoComplete="new-password"
              required
              minLength={PASSWORD_MIN_LENGTH}
              value={next}
              onChange={(e) => setNext(e.target.value)}
              hideSignal={hideSignal}
              aria-invalid={fieldErrors.next ? true : undefined}
              aria-describedby={
                [fieldErrors.next ? "reset-new-err" : null, next ? "reset-strength" : null]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
            />
            {next ? (
              <FieldHint id="reset-strength">{passwordStrengthLabel(strength)}</FieldHint>
            ) : null}
            <FieldError id="reset-new-err">{fieldErrors.next}</FieldError>
          </div>
          <div className="space-y-2">
            <FieldLabel htmlFor="reset-confirm" required>
              Confirmar nova palavra-passe
            </FieldLabel>
            <PasswordInput
              id="reset-confirm"
              name="confirm"
              autoComplete="new-password"
              required
              minLength={PASSWORD_MIN_LENGTH}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              hideSignal={hideSignal}
              aria-invalid={fieldErrors.confirm ? true : undefined}
              aria-describedby={
                [
                  fieldErrors.confirm ? "reset-confirm-err" : null,
                  confirm ? "reset-match" : null,
                ]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
            />
            {confirm ? (
              <FieldHint id="reset-match">
                {matchOk ? "As palavras-passe coincidem." : "As palavras-passe ainda não coincidem."}
              </FieldHint>
            ) : null}
            <FieldError id="reset-confirm-err">{fieldErrors.confirm}</FieldError>
          </div>
          {formError ? (
            <p className="text-sm text-red-300" role="alert">
              {formError}
            </p>
          ) : null}
          <Button type="submit" disabled={loading} className="w-full">
            {loading ? "A guardar..." : "Guardar palavra-passe"}
          </Button>
        </>
      )}
      <p className="text-center text-sm text-muted">
        <Link href="/admin/login" className="underline hover:text-cream">
          Voltar ao início de sessão
        </Link>
      </p>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <main id="conteudo" className="flex min-h-dvh items-center justify-center bg-ink px-4 py-8">
      <AdminDocumentTitle />
      <Suspense fallback={<p className="text-muted">A carregar...</p>}>
        <ResetPasswordForm />
      </Suspense>
    </main>
  );
}
