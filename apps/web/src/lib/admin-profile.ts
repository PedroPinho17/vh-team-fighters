/** Pure helpers for the admin profile page (/admin/perfil). */

import {
  PASSWORD_MIN_LENGTH,
  passwordChangeErrorMessage,
  validatePasswordChange,
} from "@/lib/password-ux";

export const PROFILE_PATH = "/admin/perfil";
export const PROFILE_PASSKEYS_PATH = `${PROFILE_PATH}#passkeys`;

export const LAST_PASSKEY_BLOCK_MESSAGE =
  "Não podes remover a única chave de acesso enquanto a conta não tiver palavra-passe. Define uma palavra-passe ou adiciona outra chave de acesso primeiro.";

export { PASSWORD_MIN_LENGTH };

/** Minimal auth-client surface used after a profile save. */
export type SessionRefreshClient = {
  getSession: (opts?: { query?: { disableCookieCache?: boolean } }) => Promise<unknown>;
  $store: { notify: (signal: string) => void };
};

/**
 * Reload the Better Auth session (bypass cookie cache) and nudge useSession()
 * so the admin header avatar/name update without a full page reload.
 */
export async function refreshAdminSession(client: SessionRefreshClient): Promise<void> {
  await client.getSession({ query: { disableCookieCache: true } });
  client.$store.notify("$sessionSignal");
}

/** A passkey can only be removed if the account keeps at least one other way in. */
export function canRemovePasskey(hasPassword: boolean, passkeyCount: number): boolean {
  return !(!hasPassword && passkeyCount <= 1);
}

/** Same rules as /admin/change-password. Returns a pt-PT error or null when valid. */
export function validateProfilePasswordChange(input: {
  current: string;
  next: string;
  confirm: string;
}): string | null {
  return passwordChangeErrorMessage(
    validatePasswordChange({
      current: input.current,
      next: input.next,
      confirm: input.confirm,
      requireCurrent: true,
    }),
  );
}

export function formatPasskeyDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("pt-PT", { day: "2-digit", month: "2-digit", year: "numeric" });
}
