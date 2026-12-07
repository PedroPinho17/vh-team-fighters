import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  canRemovePasskey,
  formatPasskeyDate,
  LAST_PASSKEY_BLOCK_MESSAGE,
  PROFILE_PASSKEYS_PATH,
  PROFILE_PATH,
  refreshAdminSession,
  validateProfilePasswordChange,
} from "./admin-profile";

describe("canRemovePasskey", () => {
  it("blocks removing the last passkey without a password", () => {
    expect(canRemovePasskey(false, 1)).toBe(false);
    expect(canRemovePasskey(false, 0)).toBe(false);
  });

  it("allows removal when a password exists or other passkeys remain", () => {
    expect(canRemovePasskey(true, 1)).toBe(true);
    expect(canRemovePasskey(false, 2)).toBe(true);
    expect(canRemovePasskey(true, 3)).toBe(true);
  });

  it("exposes a Portuguese block message", () => {
    expect(LAST_PASSKEY_BLOCK_MESSAGE).toMatch(/chave de acesso/i);
  });
});

describe("validateProfilePasswordChange", () => {
  const valid = { current: "old-password-123", next: "new-password-456", confirm: "new-password-456" };

  it("accepts a valid change", () => {
    expect(validateProfilePasswordChange(valid)).toBeNull();
  });

  it("rejects mismatched confirmation", () => {
    expect(validateProfilePasswordChange({ ...valid, confirm: "other-password-789" })).toBe(
      "As palavras-passe novas não coincidem.",
    );
  });

  it("rejects short passwords", () => {
    expect(validateProfilePasswordChange({ ...valid, next: "short", confirm: "short" })).toBe(
      "A nova palavra-passe deve ter pelo menos 12 caracteres.",
    );
  });

  it("rejects a new password equal to the current one", () => {
    const same = "same-password-123";
    expect(validateProfilePasswordChange({ current: same, next: same, confirm: same })).toBe(
      "A nova palavra-passe não pode ser igual à palavra-passe actual.",
    );
  });
});

describe("formatPasskeyDate", () => {
  it("formats using pt-PT day/month/year", () => {
    expect(formatPasskeyDate("2026-03-05T12:00:00.000Z")).toBe("05/03/2026");
  });

  it("returns empty string for missing or invalid dates", () => {
    expect(formatPasskeyDate(null)).toBe("");
    expect(formatPasskeyDate("nope")).toBe("");
  });
});

describe("profile entry points", () => {
  it("uses /admin/perfil", () => {
    expect(PROFILE_PATH).toBe("/admin/perfil");
    expect(PROFILE_PASSKEYS_PATH).toBe("/admin/perfil#passkeys");
  });

  it("security page links to the profile passkeys section", () => {
    const src = readFileSync(
      join(process.cwd(), "src/app/admin/(panel)/security/page.tsx"),
      "utf8",
    );
    expect(src).toContain("PROFILE_PASSKEYS_PATH");
    expect(src).not.toContain("addPasskey");
  });
});

describe("refreshAdminSession", () => {
  it("reloads the session without cookie cache and notifies $sessionSignal", async () => {
    const getSession = vi.fn().mockResolvedValue({ data: { user: { name: "Novo" } } });
    const notify = vi.fn();
    await refreshAdminSession({ getSession, $store: { notify } });
    expect(getSession).toHaveBeenCalledWith({ query: { disableCookieCache: true } });
    expect(notify).toHaveBeenCalledWith("$sessionSignal");
  });
});
