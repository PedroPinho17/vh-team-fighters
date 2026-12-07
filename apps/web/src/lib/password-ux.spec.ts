import { describe, expect, it } from "vitest";
import {
  PASSWORD_GENERIC_RESET_MESSAGE,
  PASSWORD_MIN_LENGTH,
  PASSWORD_TOKEN_INVALID_MESSAGE,
  passwordChangeErrorMessage,
  passwordStrength,
  passwordStrengthLabel,
  passwordsMatch,
  validatePasswordChange,
} from "./password-ux";

describe("validatePasswordChange", () => {
  const valid = {
    current: "old-password-123",
    next: "new-password-456",
    confirm: "new-password-456",
  };

  it("accepts a valid change", () => {
    expect(passwordChangeErrorMessage(validatePasswordChange(valid))).toBeNull();
  });

  it("requires current when requireCurrent is true", () => {
    expect(
      validatePasswordChange({ ...valid, current: "", requireCurrent: true }).current,
    ).toMatch(/palavra-passe actual/i);
  });

  it("skips current when requireCurrent is false (reset flow)", () => {
    expect(
      validatePasswordChange({
        next: valid.next,
        confirm: valid.confirm,
        requireCurrent: false,
      }).current,
    ).toBeUndefined();
  });

  it("rejects short passwords using Better Auth min length", () => {
    expect(PASSWORD_MIN_LENGTH).toBe(12);
    expect(
      validatePasswordChange({ ...valid, next: "short", confirm: "short" }).next,
    ).toContain(String(PASSWORD_MIN_LENGTH));
  });

  it("rejects mismatched confirmation", () => {
    expect(
      validatePasswordChange({ ...valid, confirm: "other-password-789" }).confirm,
    ).toBe("As palavras-passe novas não coincidem.");
  });

  it("rejects a new password equal to the current one", () => {
    const same = "same-password-123";
    expect(
      validatePasswordChange({ current: same, next: same, confirm: same }).next,
    ).toMatch(/não pode ser igual/i);
  });
});

describe("password strength and match", () => {
  it("labels strength in pt-PT", () => {
    expect(passwordStrength("short")).toBe("fraca");
    expect(passwordStrengthLabel(passwordStrength("short"))).toMatch(/fraca/i);
    expect(passwordStrength("Abcdefghijkl1!")).toMatch(/razoável|forte/);
  });

  it("detects matching passwords", () => {
    expect(passwordsMatch("abcdefghijkl", "abcdefghijkl")).toBe(true);
    expect(passwordsMatch("abcdefghijkl", "other")).toBe(false);
    expect(passwordsMatch("", "")).toBe(false);
  });
});

describe("reset copy", () => {
  it("never reveals whether the email exists", () => {
    expect(PASSWORD_GENERIC_RESET_MESSAGE).toMatch(/Se existir uma conta/i);
    expect(PASSWORD_GENERIC_RESET_MESSAGE.toLowerCase()).not.toMatch(/não encontr/);
  });

  it("explains expired tokens", () => {
    expect(PASSWORD_TOKEN_INVALID_MESSAGE).toMatch(/inválido|expirou/i);
  });
});
