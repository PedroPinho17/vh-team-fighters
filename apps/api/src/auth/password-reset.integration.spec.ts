import { describe, expect, it } from "vitest";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { hashPassword } from "better-auth/crypto";
import { credentialAccountFields } from "@vh/database";
import { authEmailPassword } from "./auth.config";

const EMAIL = "reset@vhteamfighters.pt";
const PASSWORD = "TempPass12!xx";
const NEXT = "NovaPalavra12!";
const USER_ID = "user_reset";

async function authWithPassword() {
  const now = new Date();
  const hash = await hashPassword(PASSWORD);
  const db: Record<string, Record<string, unknown>[]> = {
    user: [
      {
        id: USER_ID,
        name: "Ana",
        email: EMAIL,
        emailVerified: true,
        image: null,
        role: "ADMIN",
        mustChangePassword: false,
        active: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    account: [
      {
        id: "acc_reset",
        createdAt: now,
        updatedAt: now,
        ...credentialAccountFields(USER_ID, hash),
      },
    ],
    session: [],
    verification: [],
  };
  let token = "";
  const auth = betterAuth({
    database: memoryAdapter(db),
    secret: "test-secret-with-at-least-32-characters-xx",
    baseURL: "http://localhost:3000",
    emailAndPassword: {
      ...authEmailPassword,
      sendResetPassword: ({ token: next }) => {
        token = next;
        return Promise.resolve();
      },
    },
    user: {
      additionalFields: {
        role: { type: "string", required: false, input: false },
        mustChangePassword: { type: "boolean", required: false, input: false },
        active: { type: "boolean", required: false, defaultValue: true, input: false },
      },
    },
  });
  return { auth, db, takeToken: () => token };
}

async function requestReset(auth: Awaited<ReturnType<typeof authWithPassword>>["auth"]) {
  return auth.api.requestPasswordReset({
    body: {
      email: EMAIL,
      redirectTo: "http://localhost:3000/admin/reset-password",
    },
    headers: new Headers({ origin: "http://localhost:3000" }),
  });
}

describe("password reset tokens", () => {
  it("revokes every session, then rejects reuse of the same token", async () => {
    const { auth, db, takeToken } = await authWithPassword();
    const first = await auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD } });
    const second = await auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD } });
    expect(first.token).not.toBe(second.token);
    expect(db.session).toHaveLength(2);

    const requested = await requestReset(auth);
    expect(requested).toMatchObject({ status: true });
    const token = takeToken();
    expect(token.length).toBeGreaterThan(8);

    await auth.api.resetPassword({ body: { newPassword: NEXT, token } });
    expect(db.session).toHaveLength(0);
    await expect(
      auth.api.getSession({
        headers: new Headers({ cookie: `better-auth.session_token=${first.token}` }),
      }),
    ).resolves.toBeNull();
    await expect(
      auth.api.getSession({
        headers: new Headers({ cookie: `better-auth.session_token=${second.token}` }),
      }),
    ).resolves.toBeNull();

    await expect(
      auth.api.resetPassword({ body: { newPassword: "OutraPalavra12!", token } }),
    ).rejects.toThrow();

    const again = await auth.api.signInEmail({ body: { email: EMAIL, password: NEXT } });
    expect(again.token).toEqual(expect.any(String));
    await expect(
      auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD } }),
    ).rejects.toThrow();
  });

  it("rejects an expired token and leaves the other sessions in place", async () => {
    const { auth, db, takeToken } = await authWithPassword();
    await auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD } });
    expect(db.session).toHaveLength(1);

    await requestReset(auth);
    const token = takeToken();
    const row = db.verification.find((entry) => String(entry.identifier).includes(token));
    expect(row).toBeTruthy();
    row!.expiresAt = new Date(Date.now() - 60_000);

    await expect(
      auth.api.resetPassword({ body: { newPassword: NEXT, token } }),
    ).rejects.toThrow();
    expect(db.session).toHaveLength(1);
    await expect(
      auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD } }),
    ).resolves.toMatchObject({ user: { id: USER_ID } });
  });
});
