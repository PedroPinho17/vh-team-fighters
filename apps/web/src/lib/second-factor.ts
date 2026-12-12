import { formatDateTime, pendingSecondFactor } from "@vh/shared";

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
export function backupCodesFile(codes: readonly string[], clubName = "VH Team Fighters"): string {
  return [
    `${clubName}: códigos de recuperação do segundo fator`,
    `Gerados em ${formatDateTime(new Date())}`,
    "Cada código só pode ser usado uma vez. Guarda-os num local seguro.",
    "",
    ...codes,
    "",
  ].join("\n");
}
