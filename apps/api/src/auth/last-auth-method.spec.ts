import { describe, expect, it, vi } from "vitest";
import { isLastSignInMethod, LAST_AUTH_METHOD_MESSAGE } from "./last-auth-method";

describe("isLastSignInMethod", () => {
  it("is true when there is no password and at most one passkey", async () => {
    const pool = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rowCount: 0, rows: [] })
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ count: 1 }] }),
    };
    await expect(isLastSignInMethod("u1", pool)).resolves.toBe(true);
  });

  it("is false when a credential account exists", async () => {
    const pool = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ ok: 1 }] })
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ count: 1 }] }),
    };
    await expect(isLastSignInMethod("u1", pool)).resolves.toBe(false);
  });

  it("exposes the Portuguese lockout message", () => {
    expect(LAST_AUTH_METHOD_MESSAGE).toMatch(/último método/i);
  });
});
