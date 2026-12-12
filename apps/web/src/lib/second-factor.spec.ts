import { describe, expect, it } from "vitest";
import {
  backupCodesFile,
  manualKeyFrom,
  normalizeBackupCode,
  normalizeTotpCode,
  secondFactorPending,
} from "./second-factor";

describe("second factor helpers", () => {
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
