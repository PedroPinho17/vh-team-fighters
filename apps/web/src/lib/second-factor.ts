import { DEFAULT_BRAND_CONFIG, formatDateTime, pendingSecondFactor } from "@vh/shared";

export const SECOND_FACTOR_PATH = "/admin/segundo-fator";

type SessionLike = {
  user?: { role?: string | null; twoFactorEnabled?: boolean | null } | null;
  session?: { authMethod?: string | null } | null;
};

/**
 * «setup» / «verify» while a management session still lacks the second factor; else null.
 * Takes the useSession() data as is (its session type does not list the additional field).
 */
export function secondFactorPending(data: unknown): "setup" | "verify" | null {
  const session = data as SessionLike | null | undefined;
  if (!session?.user) return null;
  return pendingSecondFactor({
    role: session.user.role,
    twoFactorEnabled: session.user.twoFactorEnabled,
    authMethod: session.session?.authMethod,
  });
}

/**
 * Signed in, nothing pending and no second factor yet: the user may turn one on by choice
 * (from Perfil). Roles where it is optional, or a management account that came in by passkey.
 */
export function secondFactorOptionalSetup(data: unknown): boolean {
  const session = data as SessionLike | null | undefined;
  if (!session?.user) return false;
  return secondFactorPending(data) === null && session.user.twoFactorEnabled !== true;
}

type AuthErrorLike = { message?: string | null; status?: number; statusCode?: number; code?: string | null };

/** pt-PT message when asking for an email code fails. */
export function sendEmailCodeErrorText(err: AuthErrorLike): string {
  const status = err.status ?? err.statusCode;
  if (status === 429) return "Já pediste vários códigos. Espera um minuto antes de pedir outro.";
  if (/failed to fetch|networkerror|network error|load failed/i.test(err.message ?? "")) {
    return "Sem ligação ao servidor.";
  }
  if (status === 401) return "O início de sessão expirou. Volta atrás e introduz de novo a palavra-passe.";
  return "Não foi possível enviar o código. Tenta outra vez.";
}

/** pt-PT message for a refused email code. */
export function emailCodeErrorText(err: AuthErrorLike): string {
  const status = err.status ?? err.statusCode;
  const code = err.code ?? "";
  if (status === 429) return "Demasiadas tentativas. Espera alguns minutos antes de tentar de novo.";
  if (code === "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE") {
    return "Demasiadas tentativas com este código. Pede um código novo.";
  }
  if (code === "OTP_HAS_EXPIRED") return "O código expirou ou já foi usado. Pede um código novo.";
  if (status === 401 && /cookie|two.?factor/i.test(err.message ?? "")) {
    return "O início de sessão expirou. Volta atrás e introduz de novo a palavra-passe.";
  }
  return "Código inválido. Confirma os 6 dígitos do email mais recente.";
}

/** Only digits, at most 6 (pasted codes often come with spaces). */
export function normalizeTotpCode(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 6);
}

/** Backup codes look like «AbC12-dEf34»: keep letters, digits and the dash. */
export function normalizeBackupCode(raw: string): string {
  return raw.replace(/[^A-Za-z0-9-]/g, "").slice(0, 32);
}

/** Base32 secret of an otpauth:// URI, in groups of 4 for typing by hand. */
export function manualKeyFrom(totpURI: string): string {
  try {
    const secret = new URL(totpURI).searchParams.get("secret") ?? "";
    return secret.replace(/(.{4})/g, "$1 ").trim();
  } catch {
    return "";
  }
}

/** Plain-text file with the backup codes, for download. */
export function backupCodesFile(codes: readonly string[], clubName: string = DEFAULT_BRAND_CONFIG.clubName): string {
  return [
    `${clubName}: códigos de recuperação do segundo fator`,
    `Gerados em ${formatDateTime(new Date())}`,
    "Cada código só pode ser usado uma vez. Guarda-os num local seguro.",
    "",
    ...codes,
    "",
  ].join("\n");
}
