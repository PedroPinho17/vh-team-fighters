"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { KeyRound, Mail } from "lucide-react";
import { TWO_FACTOR_EMAIL_CODE_MINUTES } from "@vh/shared";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { refreshAdminSession } from "@/lib/admin-profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { AdminDocumentTitle } from "@/components/admin/admin-document-title";
import { BackupCodesPanel } from "@/components/admin/backup-codes-panel";
import { focusFirstInvalidField } from "@/lib/form-ux";
import {
  emailCodeErrorText,
  manualKeyFrom,
  normalizeTotpCode,
  secondFactorOptionalSetup,
  secondFactorPending,
  sendEmailCodeErrorText,
} from "@/lib/second-factor";

const PROFILE_PATH = "/admin/perfil";

type Step = "password" | "scan" | "codes" | "email" | "passkey-done";

type AuthErrorLike = { message?: string | null; status?: number; statusCode?: number };

const CARD = "w-full max-w-md space-y-4 rounded-xl border border-line bg-panel p-5 sm:p-7";

function enableErrorText(err: AuthErrorLike): string {
  const status = err.status ?? err.statusCode;
  if (status === 429) return "Demasiadas tentativas. Espera alguns minutos.";
  if (status === 400 || status === 401 || /password|invalid/i.test(err.message ?? "")) {
    return "Palavra-passe incorreta.";
  }
  return "Não foi possível iniciar a configuração. Tenta outra vez.";
}

function verifyErrorText(err: AuthErrorLike): string {
  const status = err.status ?? err.statusCode;
  if (status === 429) return "Demasiadas tentativas. Espera alguns minutos.";
  return "Código inválido ou expirado. Confirma a hora do telemóvel e tenta outra vez.";
}

export default function SecondFactorPage() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const pending = secondFactorPending(session);
  /** Turned on by choice from Perfil (not required for this session): back to Perfil at the end. */
  const optional = secondFactorOptionalSetup(session);
  const optionalFlow = useRef(false);
  const [step, setStep] = useState<Step>("password");
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [totpURI, setTotpURI] = useState("");
  const [qr, setQr] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const [saved, setSaved] = useState(false);
  const [savedError, setSavedError] = useState("");
  const [passkeyError, setPasskeyError] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [emailError, setEmailError] = useState("");
  const [emailNotice, setEmailNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [hideSignal, setHideSignal] = useState(0);
  const inFlow = step !== "password";

  useEffect(() => {
    if (!isPending && !session && step !== "passkey-done") router.replace("/admin/login");
  }, [isPending, session, step, router]);

  useEffect(() => {
    if (!isPending && session && !pending && !optional && !inFlow) router.replace("/admin");
  }, [isPending, session, pending, optional, inFlow, router]);

  /** Where the flow ends: Perfil when it was started by choice, else the panel. */
  function doneHref(): string {
    return optionalFlow.current ? PROFILE_PATH : "/admin";
  }

  /** Remembered when the flow starts: the session changes once the second factor is on. */
  function markStart() {
    if (step === "password") optionalFlow.current = optional;
  }

  useEffect(() => {
    if (!totpURI) return;
    let alive = true;
    QRCode.toDataURL(totpURI, { margin: 1, width: 224, errorCorrectionLevel: "M" })
      .then((url) => alive && setQr(url))
      .catch(() => alive && setQr(""));
    return () => {
      alive = false;
    };
  }, [totpURI]);

  async function onPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    if (!password) {
      setPasswordError("Introduz a tua palavra-passe.");
      requestAnimationFrame(() => focusFirstInvalidField(form));
      return;
    }
    setBusy(true);
    setPasswordError("");
    const { data, error } = await authClient.twoFactor.enable({ password });
    setBusy(false);
    if (error || !data || !("totpURI" in data)) {
      setPasswordError(enableErrorText((error ?? {}) as AuthErrorLike));
      requestAnimationFrame(() => focusFirstInvalidField(form));
      return;
    }
    markStart();
    setHideSignal((n) => n + 1);
    setPassword("");
    setTotpURI(data.totpURI);
    setBackupCodes(data.backupCodes);
    setStep("scan");
  }

  async function onVerify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const value = normalizeTotpCode(code);
    if (value.length !== 6) {
      setCodeError("Introduz os 6 dígitos da aplicação.");
      requestAnimationFrame(() => focusFirstInvalidField(form));
      return;
    }
    setBusy(true);
    setCodeError("");
    const { error } = await authClient.twoFactor.verifyTotp({ code: value });
    if (error) {
      setBusy(false);
      setCodeError(verifyErrorText(error as AuthErrorLike));
      requestAnimationFrame(() => focusFirstInvalidField(form));
      return;
    }
    try {
      await adminFetch("/api/admin/me/two-factor/enabled", { method: "POST" });
    } catch {
      // Audit only: the second factor is already active.
    }
    setBusy(false);
    setStep("codes");
  }

  /** Emails a code to the account address; the first one opens the «email» step. */
  async function onSendEmailCode() {
    if (busy) return;
    setBusy(true);
    setEmailError("");
    setEmailNotice("");
    const { error } = await authClient.twoFactor.sendOtp();
    setBusy(false);
    if (error) {
      setEmailError(sendEmailCodeErrorText(error as AuthErrorLike));
      return;
    }
    if (step === "email") setEmailNotice("Enviámos um código novo. Usa o mais recente.");
    else {
      markStart();
      setStep("email");
    }
  }

  async function onVerifyEmailCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const value = normalizeTotpCode(emailCode);
    if (value.length !== 6) {
      setEmailError("Introduz os 6 dígitos do email.");
      requestAnimationFrame(() => focusFirstInvalidField(form));
      return;
    }
    setBusy(true);
    setEmailError("");
    setEmailNotice("");
    const { error } = await authClient.twoFactor.verifyOtp({ code: value });
    if (error) {
      setBusy(false);
      setEmailError(emailCodeErrorText(error as AuthErrorLike));
      requestAnimationFrame(() => focusFirstInvalidField(form));
      return;
    }
    try {
      await adminFetch("/api/admin/me/two-factor/enabled", { method: "POST" });
    } catch {
      // Audit only: the second factor is already active.
    }
    try {
      await refreshAdminSession(authClient);
    } catch {
      // The panel reloads the session itself.
    }
    setBusy(false);
    router.replace(doneHref());
    router.refresh();
  }

  async function onPasskey() {
    if (busy) return;
    setBusy(true);
    setPasskeyError("");
    try {
      const { data, error } = await authClient.passkey.addPasskey({ name: "Admin VH" });
      if (error) throw new Error(error.message ?? "");
      const id = (data as { id?: string } | null | undefined)?.id;
      if (id) {
        await adminFetch("/api/admin/me/passkeys/registered", {
          method: "POST",
          body: JSON.stringify({ id, name: "Admin VH" }),
        });
      }
      await authClient.signOut();
      setStep("passkey-done");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      setPasskeyError(
        /cancel|abort|notallowed|not allowed/i.test(msg)
          ? "Registo da chave de acesso cancelado."
          : "Não foi possível registar a chave de acesso neste dispositivo.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function onFinish() {
    if (!saved) {
      setSavedError("Confirma que guardaste os códigos de recuperação.");
      document.getElementById("codes-saved")?.focus();
      return;
    }
    try {
      await refreshAdminSession(authClient);
    } catch {
      // The panel reloads the session itself.
    }
    router.replace(doneHref());
    router.refresh();
  }

  async function onSignOut() {
    await authClient.signOut();
    router.replace("/admin/login");
    router.refresh();
  }

  if (step === "passkey-done") {
    return (
      <main id="conteudo" className="flex min-h-dvh items-center justify-center bg-ink px-4 py-8">
        <AdminDocumentTitle />
        <div className={`${CARD} text-center`}>
          <h1 className="font-display text-3xl text-cream">Chave de acesso registada</h1>
          <p className="text-sm text-muted">
            A chave de acesso conta como segundo fator. Inicia sessão com ela (botão da chave no início de sessão) para
            continuar.
          </p>
          <Button type="button" className="w-full" onClick={() => router.replace("/admin/login")}>
            Ir para o início de sessão
          </Button>
        </div>
      </main>
    );
  }

  if (isPending || !session || (!pending && !optional && !inFlow)) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-ink px-4 text-muted">
        A verificar sessão...
      </div>
    );
  }

  if (pending === "verify" && !inFlow) {
    return (
      <main id="conteudo" className="flex min-h-dvh items-center justify-center bg-ink px-4 py-8">
        <AdminDocumentTitle />
        <div className={CARD}>
          <h1 className="font-display text-3xl text-cream">Confirmar segundo fator</h1>
          <p className="text-sm text-muted">
            A tua conta já tem o segundo fator ativo, mas esta sessão foi aberta só com a
            palavra-passe. Termina a sessão e entra outra vez: vais ver o pedido do código.
          </p>
          <Button type="button" className="w-full" onClick={() => void onSignOut()}>
            Terminar sessão e entrar de novo
          </Button>
        </div>
      </main>
    );
  }

  if (step === "codes") {
    return (
      <main id="conteudo" className="flex min-h-dvh items-center justify-center bg-ink px-4 py-8">
        <AdminDocumentTitle />
        <div className={CARD}>
          <h1 className="font-display text-3xl text-cream">Códigos de recuperação</h1>
          <p className="text-sm text-muted">
            Segundo fator ativo. Guarda estes códigos num local seguro (por exemplo, um gestor de
            palavras-passe): servem para entrar se perderes o telemóvel. Cada código só funciona
            uma vez e esta é a única vez que os vês.
          </p>
          <BackupCodesPanel codes={backupCodes} />
          <div className="space-y-1">
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-cream/90">
              <input
                id="codes-saved"
                type="checkbox"
                checked={saved}
                onChange={(e) => {
                  setSaved(e.target.checked);
                  if (e.target.checked) setSavedError("");
                }}
                aria-invalid={savedError ? true : undefined}
                aria-describedby={savedError ? "codes-saved-err" : undefined}
                className="h-5 w-5 rounded border-line-strong bg-field accent-[var(--accent)]"
              />
              Guardei os códigos de recuperação
            </label>
            <FieldError id="codes-saved-err">{savedError}</FieldError>
          </div>
          <Button type="button" className="w-full" onClick={() => void onFinish()}>
            Continuar para o backoffice
          </Button>
        </div>
      </main>
    );
  }

  if (step === "email") {
    return (
      <main id="conteudo" className="flex min-h-dvh items-center justify-center bg-ink px-4 py-8">
        <AdminDocumentTitle />
        <form onSubmit={onVerifyEmailCode} className={CARD} noValidate data-testid="second-factor-email">
          <h1 className="font-display text-3xl text-cream">Código por email</h1>
          <p className="text-sm text-muted">
            Enviámos um código de 6 dígitos para o email da tua conta. Daqui em diante, ao entrar com a
            palavra-passe, podes pedir sempre um código novo por email.
          </p>
          <div className="space-y-2">
            <FieldLabel htmlFor="emailCode" required>
              Código do email
            </FieldLabel>
            <Input
              id="emailCode"
              name="emailCode"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={emailCode}
              onChange={(e) => setEmailCode(normalizeTotpCode(e.target.value))}
              required
              aria-invalid={emailError ? true : undefined}
              aria-describedby={[emailError ? "emailCode-err" : null, "emailCode-hint"].filter(Boolean).join(" ")}
              className="tracking-[0.3em]"
            />
            <FieldHint id="emailCode-hint">
              Válido durante {TWO_FACTOR_EMAIL_CODE_MINUTES} minutos e só funciona uma vez. Não chegou? Vê no
              spam ou pede outro.
            </FieldHint>
            <FieldError id="emailCode-err">{emailError}</FieldError>
            {emailNotice ? (
              <p className="text-sm text-cream/80" role="status">
                {emailNotice}
              </p>
            ) : null}
          </div>
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "A confirmar..." : "Ativar segundo fator"}
          </Button>
          <div className="flex flex-col gap-1 text-sm sm:flex-row sm:justify-between">
            <button
              type="button"
              disabled={busy}
              className="inline-flex min-h-11 items-center text-accent-bright hover:text-cream disabled:opacity-60"
              onClick={() => void onSendEmailCode()}
            >
              Enviar outro código
            </button>
            <button
              type="button"
              className="inline-flex min-h-11 items-center text-muted hover:text-cream"
              onClick={() => {
                setStep("password");
                setEmailCode("");
                setEmailError("");
                setEmailNotice("");
              }}
            >
              Escolher outra opção
            </button>
          </div>
        </form>
      </main>
    );
  }

  if (step === "scan") {
    const manualKey = manualKeyFrom(totpURI);
    return (
      <main id="conteudo" className="flex min-h-dvh items-center justify-center bg-ink px-4 py-8">
        <AdminDocumentTitle />
        <form onSubmit={onVerify} className={CARD} noValidate>
          <h1 className="font-display text-3xl text-cream">Ler o código QR</h1>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
            <li>
              Abre uma aplicação de autenticação no telemóvel (por exemplo, Google Authenticator,
              Microsoft Authenticator, Aegis ou 2FAS).
            </li>
            <li>Lê o código QR ou escreve a chave manualmente.</li>
            <li>Introduz o código de 6 dígitos que a aplicação mostra.</li>
          </ol>
          <div className="flex justify-center">
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qr}
                alt="Código QR para a aplicação de autenticação"
                width={224}
                height={224}
                className="rounded-md bg-white p-2"
              />
            ) : (
              <div className="h-56 w-56 animate-pulse rounded-md bg-panel-2" aria-hidden />
            )}
          </div>
          <div className="space-y-1">
            <p className="text-sm text-cream">Chave para introduzir à mão</p>
            <p
              className="select-all break-all rounded-md border border-line bg-field px-3 py-2 font-mono text-sm text-cream"
              data-testid="manual-key"
            >
              {manualKey}
            </p>
            <p className="text-xs text-muted">Tipo: baseada no tempo (TOTP), 6 dígitos, 30 segundos.</p>
          </div>
          <div className="space-y-2">
            <FieldLabel htmlFor="totpCode" required>
              Código de 6 dígitos
            </FieldLabel>
            <Input
              id="totpCode"
              name="totpCode"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(normalizeTotpCode(e.target.value))}
              required
              aria-invalid={codeError ? true : undefined}
              aria-describedby={codeError ? "totpCode-err" : undefined}
              className="tracking-[0.3em]"
            />
            <FieldError id="totpCode-err">{codeError}</FieldError>
          </div>
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "A confirmar..." : "Ativar segundo fator"}
          </Button>
        </form>
      </main>
    );
  }

  return (
    <main id="conteudo" className="flex min-h-dvh items-center justify-center bg-ink px-4 py-8">
      <AdminDocumentTitle />
      <div className={CARD}>
        <form onSubmit={onPassword} className="space-y-4" noValidate>
          <h1 className="font-display text-3xl text-cream">Ativar segundo fator</h1>
          <p className="text-sm text-muted">
            {optional
              ? "Protege a tua conta: depois de o ativares, ao entrar com a palavra-passe é pedido também um código (da aplicação ou por email). Podes desativá-lo no perfil."
              : "As contas de gestão do backoffice precisam de um segundo fator. Só tens de o configurar uma vez; depois, ao entrar com a palavra-passe, é pedido um código (da aplicação ou por email)."}
          </p>
          <div className="space-y-2">
            <FieldLabel htmlFor="password" required>
              Palavra-passe atual
            </FieldLabel>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              hideSignal={hideSignal}
              required
              aria-invalid={passwordError ? true : undefined}
              aria-describedby={
                [passwordError ? "password-err" : null, "password-hint"].filter(Boolean).join(" ")
              }
            />
            <FieldHint id="password-hint">Confirmamos que és tu antes de gerar a chave.</FieldHint>
            <FieldError id="password-err">{passwordError}</FieldError>
          </div>
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "A preparar..." : "Continuar com aplicação de autenticação"}
          </Button>
        </form>

        <div className="relative py-1 text-center">
          <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-line" />
          <span className="relative bg-panel px-3 text-xs uppercase tracking-widest text-muted">ou</span>
        </div>

        {optional ? null : (
          <div className="space-y-2">
            <Button
              type="button"
              variant="secondary"
              className="w-full gap-2"
              disabled={busy}
              onClick={() => void onPasskey()}
            >
              <KeyRound className="h-4 w-4" aria-hidden />
              Registar uma chave de acesso neste dispositivo
            </Button>
            <p className="text-xs text-muted">
              Uma chave de acesso (impressão digital, rosto ou PIN do dispositivo) também conta como segundo
              fator. Depois de a registar, entra com ela no início de sessão.
            </p>
            {passkeyError ? (
              <p className="text-sm text-red-300" role="alert">
                {passkeyError}
              </p>
            ) : null}
          </div>
        )}

        <div className="space-y-2">
          <Button
            type="button"
            variant="secondary"
            className="w-full gap-2"
            disabled={busy}
            onClick={() => void onSendEmailCode()}
            data-testid="second-factor-email-start"
          >
            <Mail className="h-4 w-4" aria-hidden />
            Receber um código por email
          </Button>
          <p className="text-xs text-muted">
            Sem aplicação: em cada entrada recebes um código no email da conta. É a opção mais simples, mas
            protege menos: quem entrar no teu email também consegue repor a palavra-passe.
          </p>
          {emailError ? (
            <p className="text-sm text-red-300" role="alert">
              {emailError}
            </p>
          ) : null}
        </div>

        <div className="border-t border-line pt-3 text-xs text-muted">
          <p>
            Perdeste o acesso à aplicação e aos códigos de recuperação? Pede a um Super Admin para
            repor o segundo fator em Utilizadores.
          </p>
          {optional ? (
            <Link
              href={PROFILE_PATH}
              className="mt-2 inline-flex min-h-11 items-center text-sm text-accent-bright hover:text-cream"
            >
              Voltar ao perfil
            </Link>
          ) : (
            <button
              type="button"
              className="mt-2 inline-flex min-h-11 items-center text-sm text-accent-bright hover:text-cream"
              onClick={() => void onSignOut()}
            >
              Terminar sessão
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
