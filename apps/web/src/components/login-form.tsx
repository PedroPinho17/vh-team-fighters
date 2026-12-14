"use client";

import { MediaImage } from "@/components/ui/media-image";
import { FormEvent, useEffect, useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, KeyRound, Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldLabel } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import { isBackofficeRole } from "@/lib/roles";
import { safeAdminNext } from "@/lib/safe-next";
import { SECOND_FACTOR_PATH, secondFactorPending } from "@/lib/second-factor";
import { LoginTwoFactorStep } from "@/components/login-two-factor-step";
import { cn } from "@/lib/utils";

type SessionUserLike =
  | { role?: string; mustChangePassword?: boolean; active?: boolean; twoFactorEnabled?: boolean }
  | undefined;

type SessionInfoLike = { authMethod?: string | null } | undefined;

type AuthErrorLike = {
  message?: string | null;
  status?: number;
  statusCode?: number;
  code?: string | null;
};

type LoginAlert = {
  kind: "error" | "neutral";
  title: string;
  helper?: string;
  /** Highlight the password field (invalid credentials). */
  invalidCredentials?: boolean;
};

type Props = {
  clubName?: string;
  logoUrl?: string;
};

/**
 * Where a signed-in user should go, or null when they have no backoffice access.
 * Returning null (instead of "/admin") is what prevents the /admin ↔ /admin/login loop
 * for users with role NONE.
 */
function destinationFor(user: SessionUserLike, session?: SessionInfoLike): string | null {
  if (user?.active === false) return null;
  if (user?.mustChangePassword) return "/admin/change-password";
  if (!isBackofficeRole(user?.role)) return null;
  if (secondFactorPending({ user, session })) return SECOND_FACTOR_PATH;
  const next =
    typeof window === "undefined"
      ? null
      : safeAdminNext(new URLSearchParams(window.location.search).get("next"));
  return next ?? "/admin";
}

function reasonMessage(): LoginAlert | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("reason") === "deactivated"
    ? { kind: "error", title: "Conta desativada." }
    : null;
}

/** Map better-auth / network failures to the alert banner copy (pt-PT). */
export function mapLoginError(err: AuthErrorLike, source: "email" | "passkey"): LoginAlert {
  const status = err.status ?? err.statusCode;
  const message = (err.message ?? "").trim();
  const code = (err.code ?? "").toUpperCase();

  if (source === "passkey" && (/cancel|abort|notallowed|not allowed/i.test(message) || /ABORT|CANCEL/i.test(code))) {
    return { kind: "neutral", title: "Autenticação com passkey cancelada." };
  }

  if (status === 429 || /too many|rate.?limit|demasiad/i.test(message) || code.includes("RATE")) {
    return {
      kind: "error",
      title: "Demasiadas tentativas",
      helper: "Espera alguns minutos antes de tentar de novo.",
    };
  }

  if (/failed to fetch|networkerror|network error|load failed|sem ligação/i.test(message) || code === "NETWORK_ERROR") {
    return { kind: "error", title: "Sem ligação ao servidor" };
  }

  if (
    status === 401 ||
    status === 403 ||
    /invalid|incorrect|credencial|password|palavra-passe|unauthorized|email/i.test(message) ||
    /INVALID|UNAUTHORIZED|CREDENTIAL/i.test(code)
  ) {
    return {
      kind: "error",
      title: "Email ou palavra-passe incorretos",
      helper: "Confirma os dados e tenta outra vez.",
      invalidCredentials: true,
    };
  }

  return {
    kind: "error",
    title: message || (source === "passkey" ? "Falha no WebAuthn / passkey" : "Falha no login"),
  };
}

function LoginAlertBanner({ alert, id }: { alert: LoginAlert; id: string }) {
  if (alert.kind === "neutral") {
    return (
      <div
        id={id}
        role="status"
        className="rounded-lg border border-line bg-panel-2 px-4 py-3 text-sm text-cream/85"
        data-testid="login-alert"
        data-kind="neutral"
      >
        <p className="font-medium">{alert.title}</p>
        {alert.helper ? <p className="mt-1 text-muted">{alert.helper}</p> : null}
      </div>
    );
  }

  return (
    <div
      id={id}
      role="alert"
      className="flex gap-3 rounded-lg border border-accent/50 bg-accent-soft px-4 py-3"
      data-testid="login-alert"
      data-kind="error"
    >
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-accent-bright" aria-hidden />
      <div>
        <p className="font-semibold text-cream">{alert.title}</p>
        {alert.helper ? <p className="mt-1 text-sm text-cream/75">{alert.helper}</p> : null}
      </div>
    </div>
  );
}

export function LoginForm({ clubName = "VH Team Fighters", logoUrl = "/logo.png" }: Props) {
  const router = useRouter();
  const alertId = useId();
  const [alert, setAlert] = useState<LoginAlert | null>(reasonMessage);
  const [loading, setLoading] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [hideSignal, setHideSignal] = useState(0);
  const [email, setEmail] = useState("admin@vhteamfighters.pt");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [twoFactorStep, setTwoFactorStep] = useState(false);
  /** Methods Better Auth offers for this account («totp» only once the app was confirmed). */
  const [twoFactorMethods, setTwoFactorMethods] = useState<string[] | null>(null);
  const { data: session, isPending } = authClient.useSession();
  const sessionUser = session?.user as SessionUserLike;
  const deactivatedSession = Boolean(session) && sessionUser?.active === false;
  const destination = session && !deactivatedSession ? destinationFor(sessionUser, session?.session as SessionInfoLike) : null;
  const noAccess = Boolean(session) && !deactivatedSession && destination === null;
  const credentialsInvalid = Boolean(alert?.invalidCredentials);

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
    const target = destinationFor(
      data?.user as SessionUserLike,
      data?.session as SessionInfoLike,
    );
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
    if (loading) return;
    setLoading(true);
    setAlert(null);
    const normalizedEmail = normalizeTextInput(email, "email");
    const { data, error: err } = await authClient.signIn.email({
      email: normalizedEmail,
      password,
      rememberMe,
    } as Parameters<typeof authClient.signIn.email>[0] & { rememberMe: boolean });
    if (err) {
      setLoading(false);
      setAlert(mapLoginError(err as AuthErrorLike, "email"));
      requestAnimationFrame(() => focusFirstInvalidField(e.currentTarget));
      return;
    }
    setHideSignal((n) => n + 1);
    setPassword("");
    const redirect = data as { twoFactorRedirect?: boolean; twoFactorMethods?: string[] } | null;
    if (redirect?.twoFactorRedirect) {
      // No session yet: a code from the app, the email or a backup code completes it.
      setTwoFactorMethods(Array.isArray(redirect.twoFactorMethods) ? redirect.twoFactorMethods : null);
      setTwoFactorStep(true);
      setLoading(false);
      return;
    }
    await goAdmin();
    setLoading(false);
  }

  async function onPasskey() {
    if (passkeyLoading) return;
    setPasskeyLoading(true);
    setAlert(null);
    const { error: err } = await authClient.signIn.passkey();
    setPasskeyLoading(false);
    if (err) {
      setAlert(mapLoginError(err as AuthErrorLike, "passkey"));
      return;
    }
    await goAdmin();
  }

  if (noAccess) {
    return (
      <div
        role="alert"
        className="w-full max-w-[420px] space-y-4 rounded-xl border border-line bg-panel p-5 text-center shadow-2xl sm:p-7"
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

  if (twoFactorStep && !session) {
    return (
      <LoginTwoFactorStep
        methods={twoFactorMethods}
        onVerified={async () => {
          setTwoFactorStep(false);
          await goAdmin();
        }}
        onCancel={() => setTwoFactorStep(false)}
      />
    );
  }

  if (isPending || deactivatedSession || session) {
    return <p className="text-center text-muted">A redirecionar...</p>;
  }

  return (
    <form
      onSubmit={onSubmit}
      className="w-full max-w-[420px] space-y-5"
      noValidate
      data-testid="login-form"
    >
      <div className="mb-2 flex items-center gap-3 lg:hidden">
        <MediaImage src={logoUrl} alt="" width={40} height={40} className="h-10 w-10 object-contain" />
        <p className="font-display text-lg tracking-wide text-cream uppercase">{clubName}</p>
      </div>

      <div>
        <h1 className="font-display text-[52px] leading-none tracking-wide text-cream uppercase">
          Entrar
        </h1>
        <p className="mt-2 text-sm text-muted">Acesso reservado à equipa do clube.</p>
      </div>

      {alert ? <LoginAlertBanner alert={alert} id={alertId} /> : null}

      <div className="space-y-2">
        <FieldLabel htmlFor="email" className="text-cream" required>
          Email
        </FieldLabel>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username webauthn"
          inputMode="email"
          placeholder="admin@vhteamfighters.pt"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          aria-invalid={credentialsInvalid ? true : undefined}
          aria-describedby={alert ? alertId : undefined}
          className="h-12 rounded-lg border-line-strong bg-field text-cream"
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <FieldLabel htmlFor="password" className="text-cream" required>
            Palavra-passe
          </FieldLabel>
          <Link
            href="/admin/forgot-password"
            className="text-sm text-accent-bright hover:text-cream"
          >
            Esqueci-me da palavra-passe
          </Link>
        </div>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="current-password webauthn"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          hideSignal={hideSignal}
          aria-invalid={credentialsInvalid ? true : undefined}
          aria-describedby={alert ? alertId : undefined}
          className={cn(
            "h-12 rounded-lg border-line-strong bg-field text-cream",
            credentialsInvalid && "border-accent focus-visible:border-accent",
          )}
        />
      </div>

      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-cream/90">
        <input
          type="checkbox"
          checked={rememberMe}
          onChange={(e) => setRememberMe(e.target.checked)}
          className="h-5 w-5 rounded border-line-strong bg-field accent-[var(--accent)]"
          data-testid="login-remember"
        />
        Manter sessão iniciada neste dispositivo
      </label>

      <Button
        type="submit"
        disabled={loading || passkeyLoading}
        className="relative h-[52px] w-full text-base"
        data-testid="login-submit"
      >
        <span className={cn(loading && "invisible")}>Entrar</span>
        {loading ? (
          <Loader2
            className="absolute inset-0 m-auto h-5 w-5 animate-spin"
            aria-hidden
            data-testid="login-submit-spinner"
          />
        ) : null}
        <span className="sr-only">{loading ? "A entrar..." : null}</span>
      </Button>

      <div className="relative py-1 text-center">
        <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-line" />
        <span className="relative bg-ink px-3 text-xs uppercase tracking-widest text-muted">ou</span>
      </div>

      <Button
        type="button"
        variant="secondary"
        className="relative h-[52px] w-full gap-2 border border-line-strong bg-transparent text-base"
        disabled={passkeyLoading || loading}
        onClick={onPasskey}
        data-testid="login-passkey"
      >
        <span className={cn("inline-flex items-center gap-2", passkeyLoading && "invisible")}>
          <KeyRound className="h-4 w-4" aria-hidden />
          Entrar com Passkey
        </span>
        {passkeyLoading ? (
          <Loader2
            className="absolute inset-0 m-auto h-5 w-5 animate-spin"
            aria-hidden
            data-testid="login-passkey-spinner"
          />
        ) : null}
        <span className="sr-only">{passkeyLoading ? "A aguardar dispositivo..." : null}</span>
      </Button>

      <p className="pt-2 text-center text-sm text-muted">
        <Link href="/" className="inline-flex min-h-11 items-center hover:text-cream">
          ← Voltar ao site
        </Link>
      </p>
    </form>
  );
}
