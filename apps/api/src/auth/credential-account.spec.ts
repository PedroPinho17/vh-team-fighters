import { describe, expect, it } from "vitest";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { hashPassword } from "better-auth/crypto";
import { credentialAccountFields } from "@vh/database";
import { authEmailPassword } from "./auth.config";

const EMAIL = "admin@vhteamfighters.pt";
const PASSWORD = "SeedAdminPass12!";
const USER_ID = "user_seed_admin";

/**
 * Real Better Auth instance (in-memory DB) fed with the exact account shape the
 * seed writes. Guards against Better Auth upgrades changing how credential
 * accounts are looked up (1.7 requires accountId === userId).
 */
async function authWithSeededAdmin(account: Record<string, unknown>) {
  const now = new Date();
  const db: Record<string, Record<string, unknown>[]> = {
    user: [
      {
        id: USER_ID,
        name: "Admin",
        email: EMAIL,
        emailVerified: true,
        image: null,
        role: "ADMIN",
        mustChangePassword: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    account: [{ id: "acc_1", createdAt: now, updatedAt: now, ...account }],
    session: [],
    verification: [],
  };
  const auth = betterAuth({
    database: memoryAdapter(db),
    secret: "test-secret-with-at-least-32-characters-xx",
    baseURL: "http://localhost:3000",
    emailAndPassword: { ...authEmailPassword },
    user: {
      additionalFields: {
        role: { type: "string", required: false, input: false },
        mustChangePassword: { type: "boolean", required: false, input: false },
      },
    },
  });
  return { auth, db };
}

describe("seeded credential account (Better Auth ≥1.7)", () => {
  it("credentialAccountFields uses the user id as accountId", () => {
    expect(credentialAccountFields(USER_ID, "hash")).toEqual({
      userId: USER_ID,
      accountId: USER_ID,
      providerId: "credential",
      password: "hash",
    });
  });

  it("the seeded admin can sign in and is found for password changes", async () => {
    const hash = await hashPassword(PASSWORD);
    const { auth } = await authWithSeededAdmin(credentialAccountFields(USER_ID, hash));

    const result = await auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD } });
    expect(result.user.id).toBe(USER_ID);
    expect(result.token).toEqual(expect.any(String));

    const ctx = await auth.$context;
    await expect(ctx.internalAdapter.findCredentialAccount(USER_ID)).resolves.toMatchObject({
      userId: USER_ID,
      providerId: "credential",
    });
  });

  it("rejects the legacy accountId = email shape (what the migration fixes)", async () => {
    const hash = await hashPassword(PASSWORD);
    const { auth } = await authWithSeededAdmin({
      userId: USER_ID,
      accountId: EMAIL,
      providerId: "credential",
      password: hash,
    });
    await expect(
      auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD } }),
    ).rejects.toMatchObject({ body: { code: "INVALID_EMAIL_OR_PASSWORD" } });
  });
});
