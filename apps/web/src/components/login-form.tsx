"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isBackofficeRole } from "@/lib/roles";
import { safeAdminNext } from "@/lib/safe-next";

type SessionUserLike =
  | { role?: string; mustChangePassword?: boolean; active?: boolean }
  | undefined;

/**
 * Where a signed-in user should go, or null when they have no backoffice access.
 * Returning null (instead of "/admin") is what prevents the /admin ↔ /admin/login loop
 * for users with role NONE.
 */
function destinationFor(user: SessionUserLike): string | null {
  if (user?.active === false) return null;
  if (user?.mustChangePassword) return "/admin/change-password";
  if (!isBackofficeRole(user?.role)) return null;
  const next =
    typeof window === "undefined"
      ? null
      : safeAdminNext(new URLSearchParams(window.location.search).get("next"));
  return next ?? "/admin";
}

function reasonMessage(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("reason") === "deactivated"
    ? "Conta desactivada."
    : "";
}

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState(reasonMessage);
  const [loading, setLoading] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { data: session, isPending } = authClient.useSession();
  const sessionUser = session?.user as SessionUserLike;
  const deactivatedSession = Boolean(session) && sessionUser?.active === false;
  const destination = session && !deactivatedSession ? destinationFor(sessionUser) : null;
  const noAccess = Boolean(session) && !deactivatedSession && destination === null;

  useEffect(() => {
    if (!isPending && deactivatedSession) {
      void authClient.signOut().finally(() => {
        router.replace("/admin/login?reason=deactivated");
      });
    }
  }, [isPending, deactivatedSession, router]);

  useEffect(() => {
    if (!isPending && destination) {
      router.replace(destination);
    }
  }, [isPending, destination, router]);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !window.PublicKeyCredential ||
      !PublicKeyCredential.isConditionalMediationAvailable
    ) {
      return;
    }
    void PublicKeyCredential.isConditionalMediationAvailable().then((ok) => {
      if (ok) void authClient.signIn.passkey({ autoFill: true });
    });
  }, []);

  async function goAdmin() {
    const { data } = await authClient.getSession();
    const target = destinationFor(data?.user as SessionUserLike);
    if (!target) return; // useSession updates and the no-access notice is shown
    router.replace(target);
    router.refresh();
  }

  async function onSignOut() {
    setSigningOut(true);
    try {
      await authClient.signOut();
    } finally {
      setSigningOut(false);
      router.refresh();
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    const { error: err } = await authClient.signIn.email({ email, password });
    setLoading(false);
    if (err) {
      setError(err.message ?? "Falha no login");
      return;
    }
    await goAdmin();
  }

  async function onPasskey() {
    setPasskeyLoading(true);
    setError("");
    const { error: err } = await authClient.signIn.passkey();
    setPasskeyLoading(false);
    if (err) {
      setError(err.message ?? "Falha no WebAuthn / passkey");
      return;
    }
    await goAdmin();
  }

  if (noAccess) {
    return (
      <div
        role="alert"
        className="w-full max-w-md space-y-4 rounded-xl border border-line bg-panel p-7 text-center shadow-2xl"
      >
        <h1 className="font-display text-3xl tracking-wide text-cream">Sem acesso ao backoffice.</h1>
        <p className="text-sm text-muted">
          A conta <span className="text-cream">{session?.user.email}</span> não tem permissões de
          administração. Se achas que é um erro, contacta o responsável do site.
        </p>
        <Button type="button" className="w-full" disabled={signingOut} onClick={onSignOut}>
          {signingOut ? "A terminar sessão..." : "Terminar sessão"}
        </Button>
      </div>
    );
  }

  if (isPending || deactivatedSession || session) {
    return <p className="text-center text-muted">A redirecionar...</p>;
  }

  return (
    <form
      onSubmit={onSubmit}
      className="w-full max-w-md space-y-4 rounded-xl border border-line bg-panel p-7 shadow-2xl"
    >
      <div className="mb-2 flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" className="h-12 w-12 object-contain" />
        <div>
          <h1 className="font-display text-3xl tracking-wide text-cream">VH Admin</h1>
          <p className="text-xs uppercase tracking-widest text-muted">Login</p>
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="email" className="text-cream/70">
          Email
        </Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username webauthn"
          defaultValue="admin@vhteamfighters.local"
          required
          className="border-line-strong bg-field text-cream"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password" className="text-cream/70">
          Password
        </Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password webauthn"
          required
          className="border-line-strong bg-field text-cream"
        />
      </div>
      {error && <p className="text-sm text-red-400">{error}</p>}
      <Button type="submit" disabled={loading} className="w-full">
        {loading ? "A entrar..." : "Entrar"}
      </Button>
      <Button
        type="button"
        variant="secondary"
        className="w-full"
        disabled={passkeyLoading}
        onClick={onPasskey}
      >
        {passkeyLoading ? "A aguardar dispositivo..." : "Entrar com Passkey"}
      </Button>
    </form>
  );
}
