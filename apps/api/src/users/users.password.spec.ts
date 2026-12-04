import { describe, expect, it } from "vitest";
import { authEmailPassword } from "../auth/auth.config";
import { generateTemporaryPassword } from "./users.password";

describe("generateTemporaryPassword", () => {
  it("meets the Better Auth minimum length and is random", () => {
    const a = generateTemporaryPassword();
    const b = generateTemporaryPassword();
    expect(a.length).toBeGreaterThanOrEqual(authEmailPassword.minPasswordLength);
    expect(a).toMatch(/^[A-Z2-9_]{4}(-[A-Z2-9_]{4}){3}$/);
    expect(a).not.toBe(b);
  });

  it("never goes below the minimum even if a shorter length is requested", () => {
    const pwd = generateTemporaryPassword(4);
    expect(pwd.replace(/-/g, "").length).toBeGreaterThanOrEqual(authEmailPassword.minPasswordLength);
  });
});
