import { describe, expect, it } from "vitest";
import {
  backupCodesFile,
  emailCodeErrorText,
  manualKeyFrom,
  sendEmailCodeErrorText,
  normalizeBackupCode,
  normalizeTotpCode,
  secondFactorOptionalSetup,
  secondFactorPending,
} from "./second-factor";

describe("second factor helpers", () => {
  it("allows turning it on by choice only when nothing is pending and it is still off", () => {
    expect(secondFactorOptionalSetup({ user: { role: "EDITOR" }, session: { authMethod: "password" } })).toBe(true);
    expect(secondFactorOptionalSetup({ user: { role: "ADMIN" }, session: { authMethod: "passkey" } })).toBe(true);
    expect(secondFactorOptionalSetup({ user: { role: "ADMIN" }, session: { authMethod: "password" } })).toBe(false);
    expect(secondFactorOptionalSetup({ user: { role: "EDITOR", twoFactorEnabled: true }, session: {} })).toBe(false);
    expect(secondFactorOptionalSetup(null)).toBe(false);
  });

  it("knows when a management session still needs the second factor", () => {
    expect(secondFactorPending({ user: { role: "ADMIN" }, session: { authMethod: "password" } })).toBe("setup");
    expect(secondFactorPending({ user: { role: "ADMIN", twoFactorEnabled: true }, session: {} })).toBe("verify");
    expect(secondFactorPending({ user: { role: "SUPER_ADMIN" }, session: { authMethod: "passkey" } })).toBeNull();
    expect(secondFactorPending({ user: { role: "EDITOR" }, session: { authMethod: "password" } })).toBeNull();
    expect(secondFactorPending(null)).toBeNull();
  });

  it("cleans typed or pasted codes", () => {
    expect(normalizeTotpCode(" 123 456 7")).toBe("123456");
    expect(normalizeBackupCode(" AbC12-dEf34 \n")).toBe("AbC12-dEf34");
  });

  it("shows the manual key in groups of four", () => {
    expect(manualKeyFrom("otpauth://totp/VH:ana?secret=ABCDEFGHIJKL&issuer=VH")).toBe("ABCD EFGH IJKL");
    expect(manualKeyFrom("not a uri")).toBe("");
  });

  it("writes the backup codes file in pt-PT", () => {
    const file = backupCodesFile(["a1-b2", "c3-d4"]);
    expect(file).toContain("códigos de recuperação");
    expect(file).toContain("a1-b2\nc3-d4");
  });
});

describe("email code messages", () => {
  it("explains why a code could not be sent", () => {
    expect(sendEmailCodeErrorText({ status: 429 })).toContain("Espera um minuto");
    expect(sendEmailCodeErrorText({ message: "Failed to fetch" })).toBe("Sem ligação ao servidor.");
    expect(sendEmailCodeErrorText({ status: 401 })).toContain("expirou");
    expect(sendEmailCodeErrorText({ status: 500 })).toBe("Não foi possível enviar o código. Tenta outra vez.");
  });

  it("explains a refused code", () => {
    expect(emailCodeErrorText({ status: 400, code: "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE" })).toContain("Pede um código novo");
    expect(emailCodeErrorText({ status: 400, code: "OTP_HAS_EXPIRED" })).toContain("expirou ou já foi usado");
    expect(emailCodeErrorText({ status: 429 })).toContain("Demasiadas tentativas");
    expect(emailCodeErrorText({ status: 401, message: "Invalid two factor cookie" })).toContain("início de sessão expirou");
    expect(emailCodeErrorText({ status: 401, code: "INVALID_CODE" })).toBe("Código inválido. Confirma os 6 dígitos do email mais recente.");
  });
});
