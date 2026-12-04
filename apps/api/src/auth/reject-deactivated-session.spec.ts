import { beforeEach, describe, expect, it } from "vitest";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { hashPassword } from "better-auth/crypto";
import { credentialAccountFields } from "@vh/database";
import { authEmailPassword } from "./auth.config";
import {
  DEACTIVATED_ACCOUNT_MESSAGE,
  rejectDeactivatedSession,
} from "./reject-deactivated-session";

const EMAIL = "inactive@vhteamfighters.pt";
const PASSWORD = "TempPass12!xx";
const USER_ID = "user_inactive";

async function authWithActiveFlag(active: boolean) {
  const now = new Date();
  const hash = await hashPassword(PASSWORD);
  const db: Record<string, Record<string, unknown>[]> = {
    user: [
      {
        id: USER_ID,
        name: "Inactive",
        email: EMAIL,
        emailVerified: true,
        image: null,
        role: "ADMIN",
        mustChangePassword: false,
        active,
        createdAt: now,
        updatedAt: now,
      },
    ],
    account: [
      {
        id: "acc_1",
        createdAt: now,
        updatedAt: now,
        ...credentialAccountFields(USER_ID, hash),
      },
    ],
    session: [],
    verification: [],
  };
  const auth = betterAuth({
    database: memoryAdapter(db),
    secret: "test-secret-with-at-least-32-characters-xx",
    baseURL: "http://localhost:3000",
    emailAndPassword: { ...authEmailPassword },
    databaseHooks: {
      session: {
        create: {
          before: rejectDeactivatedSession,
        },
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
  return { auth, db };
}

describe("rejectDeactivatedSession", () => {
  it("throws FORBIDDEN when active === false", async () => {
    await expect(
      rejectDeactivatedSession(
        { userId: "u1" },
        { context: { internalAdapter: { findUserById: async () => ({ active: false }) } } },
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
      body: { message: DEACTIVATED_ACCOUNT_MESSAGE },
    });
  });

  it("allows the session when active is missing or true", async () => {
    const session = { userId: "u1", token: "t" };
    await expect(
      rejectDeactivatedSession(session, {
        context: { internalAdapter: { findUserById: async () => ({ active: true }) } },
      }),
    ).resolves.toEqual({ data: session });
    await expect(
      rejectDeactivatedSession(session, {
        context: { internalAdapter: { findUserById: async () => ({}) } },
      }),
    ).resolves.toEqual({ data: session });
  });
});

describe("deactivated account sign-in (session.create hook)", () => {
  beforeEach(() => {
    // memory adapter is per-call; nothing shared to reset
  });

  it("rejects login of a deactivated user", async () => {
    const { auth } = await authWithActiveFlag(false);
    await expect(
      auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD } }),
    ).rejects.toMatchObject({
      statusCode: 403,
      body: { message: DEACTIVATED_ACCOUNT_MESSAGE },
    });
  });

  it("allows login again after reactivation", async () => {
    const { auth, db } = await authWithActiveFlag(false);
    await expect(
      auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD } }),
    ).rejects.toMatchObject({ statusCode: 403 });

    db.user[0].active = true;
    const result = await auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD } });
    expect(result.user.id).toBe(USER_ID);
    expect(result.token).toEqual(expect.any(String));
  });
});
