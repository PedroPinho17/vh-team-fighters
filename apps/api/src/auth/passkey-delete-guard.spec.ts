import { describe, expect, it, vi } from "vitest";
import { APIError } from "better-auth/api";
import { LAST_AUTH_METHOD_MESSAGE } from "./last-auth-method";
import { guardPasskeyDelete } from "./passkey-delete-guard";

describe("guardPasskeyDelete", () => {
  it("ignores other paths", async () => {
    const pool = { query: vi.fn() };
    await expect(
      guardPasskeyDelete({ path: "/sign-in/email", userId: "u1", pool }),
    ).resolves.toBeUndefined();
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("rejects when the caller has no session user", async () => {
    await expect(
      guardPasskeyDelete({ path: "/passkey/delete-passkey", userId: null, pool: { query: vi.fn() } }),
    ).rejects.toBeInstanceOf(APIError);
  });

  it("rejects removing the last sign-in method with the PT message", async () => {
    const pool = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rowCount: 0, rows: [] })
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ count: 1 }] }),
    };
    await expect(
      guardPasskeyDelete({ path: "/passkey/delete-passkey", userId: "u1", pool }),
    ).rejects.toSatisfy((error: unknown) => {
      expect(error).toBeInstanceOf(APIError);
      const body = error as APIError & { body?: { message?: string }; message?: string };
      const message = body.body?.message ?? body.message ?? String(error);
      expect(message).toContain(LAST_AUTH_METHOD_MESSAGE.slice(0, 24));
      return true;
    });
  });

  it("allows delete when a password or another passkey remains", async () => {
    const pool = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ ok: 1 }] })
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ count: 1 }] }),
    };
    await expect(
      guardPasskeyDelete({ path: "/passkey/delete-passkey", userId: "u1", pool }),
    ).resolves.toBeUndefined();
  });
});
