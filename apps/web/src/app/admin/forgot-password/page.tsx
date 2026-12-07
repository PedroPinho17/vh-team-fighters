"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { AdminDocumentTitle } from "@/components/admin/admin-document-title";
import { requestPasswordReset } from "@/lib/auth-password-reset";
import { normalizeTextInput } from "@/lib/form-ux";
import { PASSWORD_GENERIC_RESET_MESSAGE } from "@/lib/password-ux";

export default function ForgotPasswordPage() {
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    const normalized = normalizeTextInput(email, "email");
    try {
      const redirectTo =
        typeof window !== "undefined"
          ? `${window.location.origin}/admin/reset-password`
          : "/admin/reset-password";
      // Better Auth always returns a generic success (even when the email is unknown).
      await requestPasswordReset(normalized, redirectTo);
      setDone(true);
    } catch {
      setDone(true);
    } finally {
      setLoading(false);
      setEmail("");
    }
  }

  return (
    <main id="conteudo" className="flex min-h-dvh items-center justify-center bg-ink px-4 py-8">
      <AdminDocumentTitle />
      {done ? (
        <div className="w-full max-w-md space-y-4 rounded-xl border border-line bg-panel p-5 shadow-2xl sm:p-7">
          <h1 className="font-display text-3xl tracking-wide text-cream">Pedido enviado</h1>
          <p className="text-sm text-muted" role="status">
            {PASSWORD_GENERIC_RESET_MESSAGE}
          </p>
          <Link
            href="/admin/login"
            className="inline-flex h-11 w-full items-center justify-center rounded-md bg-accent text-sm font-semibold text-white hover:bg-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Voltar ao início de sessão
          </Link>
        </div>
      ) : (
        <form
          onSubmit={onSubmit}
          className="w-full max-w-md space-y-4 rounded-xl border border-line bg-panel p-5 shadow-2xl sm:p-7"
          noValidate
        >
          <h1 className="font-display text-3xl tracking-wide text-cream">Esqueci-me da palavra-passe</h1>
          <p className="text-sm text-muted">
            Indica o email da conta. Se existir, recebes uma ligação para escolher uma nova palavra-passe.
          </p>
          <div className="space-y-2">
            <FieldLabel htmlFor="forgot-email" required>
              Email
            </FieldLabel>
            <Input
              id="forgot-email"
              name="email"
              type="email"
              autoComplete="username"
              inputMode="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "forgot-error" : undefined}
              className="border-line-strong bg-field text-cream"
            />
            <FieldError id="forgot-error">{error}</FieldError>
          </div>
          <Button type="submit" disabled={loading} className="w-full">
            {loading ? "A enviar..." : "Enviar ligação"}
          </Button>
          <p className="text-center text-sm text-muted">
            <Link href="/admin/login" className="underline hover:text-cream">
              Voltar ao início de sessão
            </Link>
          </p>
        </form>
      )}
    </main>
  );
}
