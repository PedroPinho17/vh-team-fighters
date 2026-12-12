import { describe, expect, it } from "vitest";
import { sessionAuthMethodFor, stampSessionAuthMethod } from "./session-auth-method";

describe("sessionAuthMethodFor", () => {
  it("names the method from the endpoint that opens the session", () => {
    expect(sessionAuthMethodFor({}, { path: "/passkey/verify-authentication" })).toBe("passkey");
    expect(sessionAuthMethodFor({}, { path: "/two-factor/verify-totp" })).toBe("second-factor");
    expect(sessionAuthMethodFor({}, { path: "/two-factor/verify-backup-code" })).toBe("second-factor");
    expect(sessionAuthMethodFor({}, { path: "/sign-in/email" })).toBe("password");
  });

  it("a password sign-in never inherits a stronger method", () => {
    expect(sessionAuthMethodFor({ authMethod: "passkey" }, { path: "/sign-in/email" })).toBe("password");
  });

  it("other endpoints keep the method of the session they replace, else password", () => {
    expect(sessionAuthMethodFor({ authMethod: "second-factor" }, { path: "/change-password" })).toBe("second-factor");
    expect(
      sessionAuthMethodFor({}, { path: "/change-password", context: { session: { session: { authMethod: "passkey" } } } }),
    ).toBe("passkey");
    expect(sessionAuthMethodFor({ authMethod: "admin" }, { path: "/change-password" })).toBe("password");
    expect(sessionAuthMethodFor({}, null)).toBe("password");
  });

  it("the hook returns the session with the method stamped", async () => {
    await expect(stampSessionAuthMethod({ userId: "u1" } as { userId: string; authMethod?: unknown }, { path: "/passkey/x" })).resolves.toEqual({
      data: { userId: "u1", authMethod: "passkey" },
    });
  });
});
