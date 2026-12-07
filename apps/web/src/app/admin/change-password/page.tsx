"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { AdminDocumentTitle } from "@/components/admin/admin-document-title";
import { focusFirstInvalidField } from "@/lib/form-ux";
import {
  PASSWORD_MIN_LENGTH,
  passwordStrength,
  passwordStrengthLabel,
  passwordsMatch,
  validatePasswordChange,
} from "@/lib/password-ux";

export default function ChangePasswordPage() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    current?: string;
    next?: string;
    confirm?: string;
  }>({});
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hideSignal, setHideSignal] = useState(0);

  const mustChange = Boolean(
    (session?.user as { mustChangePassword?: boolean } | undefined)?.mustChangePassword,
  );
  const strength = useMemo(() => passwordStrength(next), [next]);
  const matchOk = passwordsMatch(next, confirm);

  useEffect(() => {
    if (!isPending && !session && !done) {
      router.replace("/admin/login");
    }
  }, [isPending, session, router, done]);

  useEffect(() => {
    if (!isPending && session && !mustChange && !done) {
      router.replace("/admin");
    }
  }, [isPending, session, mustChange, router, done]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    const errors = validatePasswordChange({ current, next, confirm, requireCurrent: true });
    setFieldErrors({ current: errors.current, next: errors.next, confirm: errors.confirm });
    if (errors.current || errors.next || errors.confirm) {
      requestAnimationFrame(() => focusFirstInvalidField(e.currentTarget));
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/me/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const msg = data?.message;
        throw new Error(
          typeof msg === "string"
            ? msg
            : Array.isArray(msg)
              ? msg.join(", ")
              : "Não foi possível alterar a palavra-passe.",
        );
      }
      setHideSignal((n) => n + 1);
      await authClient.signOut();
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro");
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-ink px-4 py-8">
        <AdminDocumentTitle />
        <div className="w-full max-w-md space-y-4 rounded-xl border border-line bg-panel p-5 sm:p-7 text-center">
          <h1 className="font-display text-3xl text-cream">Palavra-passe alterada</h1>
          <p className="text-sm text-muted">Inicia sessão com a nova palavra-passe.</p>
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
      </div>
    );
  }

  if (isPending || !session) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-ink px-4 text-muted">
        A carregar...
      </div>
    );
  }

  return (
    <main id="conteudo" className="flex min-h-dvh items-center justify-center bg-ink px-4 py-8">
      <AdminDocumentTitle />
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md space-y-4 rounded-xl border border-line bg-panel p-5 sm:p-7"
        noValidate
      >
        <h1 className="font-display text-3xl text-cream">Alterar palavra-passe</h1>
        <p className="text-sm text-muted">
          A conta foi criada com uma palavra-passe temporária. Define uma nova antes de continuar.
          Depois terás de iniciar sessão com a nova palavra-passe.
        </p>
        <div className="space-y-2">
          <FieldLabel htmlFor="currentPassword" required>
            Palavra-passe atual
          </FieldLabel>
          <PasswordInput
            id="currentPassword"
            name="currentPassword"
            required
            minLength={PASSWORD_MIN_LENGTH}
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            hideSignal={hideSignal}
            aria-invalid={fieldErrors.current ? true : undefined}
            aria-describedby={fieldErrors.current ? "current-err" : undefined}
          />
          <FieldError id="current-err">{fieldErrors.current}</FieldError>
        </div>
        <div className="space-y-2">
          <FieldLabel htmlFor="newPassword" required>
            Nova palavra-passe
          </FieldLabel>
          <PasswordInput
            id="newPassword"
            name="newPassword"
            required
            minLength={PASSWORD_MIN_LENGTH}
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            hideSignal={hideSignal}
            aria-invalid={fieldErrors.next ? true : undefined}
            aria-describedby={
              [fieldErrors.next ? "new-err" : null, next ? "new-strength" : null]
                .filter(Boolean)
                .join(" ") || undefined
            }
          />
          {next ? <FieldHint id="new-strength">{passwordStrengthLabel(strength)}</FieldHint> : null}
          <FieldError id="new-err">{fieldErrors.next}</FieldError>
        </div>
        <div className="space-y-2">
          <FieldLabel htmlFor="confirm" required>
            Confirmar nova palavra-passe
          </FieldLabel>
          <PasswordInput
            id="confirm"
            name="confirm"
            required
            minLength={PASSWORD_MIN_LENGTH}
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            hideSignal={hideSignal}
            aria-invalid={fieldErrors.confirm ? true : undefined}
            aria-describedby={
              [fieldErrors.confirm ? "confirm-err" : null, confirm ? "confirm-match" : null]
                .filter(Boolean)
                .join(" ") || undefined
            }
          />
          {confirm ? (
            <FieldHint id="confirm-match">
              {matchOk ? "As palavras-passe coincidem." : "As palavras-passe ainda não coincidem."}
            </FieldHint>
          ) : null}
          <FieldError id="confirm-err">{fieldErrors.confirm}</FieldError>
        </div>
        {error && (
          <p className="text-sm text-red-400" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" disabled={loading} className="w-full">
          {loading ? "A guardar..." : "Guardar e entrar"}
        </Button>
      </form>
    </main>
  );
}
