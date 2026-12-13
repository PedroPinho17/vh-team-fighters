import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { hashPassword } from "better-auth/crypto";
import { twoFactor } from "better-auth/plugins";
import { credentialAccountFields } from "@vh/database";
import { pendingSecondFactor } from "@vh/shared";
import { authEmailPassword, authTwoFactorOptions } from "./auth.config";
import { stampSessionAuthMethod } from "./session-auth-method";
import { TWO_FACTOR_MANDATORY_MESSAGE, assertTwoFactorMayBeDisabled } from "./two-factor-disable-guard";

const EMAIL = "gestao@vhteamfighters.pt";
const PASSWORD = "Gestao12!segura";
const USER_ID = "user_2fa";

/** RFC 6238 TOTP (SHA-1, 6 digits, 30 s), from the otpauth:// URI Better Auth returns. */
function totpFrom(uri: string, at = Date.now()): string {
  const secret = new URL(uri).searchParams.get("secret") ?? "";
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secret.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const mac = createHmac("sha1", key).update(counter).digest();
  const offset = mac[mac.length - 1]! & 0xf;
  const code = (mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, "0");
}

/** `Cookie` header from the `Set-Cookie` headers of a response. */
function cookiesFrom(headers: Headers, jar = new Map<string, string>()): Headers {
  for (const line of headers.getSetCookie()) {
    const [pair] = line.split(";");
    const [name, ...rest] = pair!.split("=");
    const value = rest.join("=");
    if (/max-age=0/i.test(line) || value === "") jar.delete(name!.trim());
    else jar.set(name!.trim(), value);
  }
  return new Headers({ cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") });
}

async function buildAuth(role = "ADMIN") {
  const now = new Date();
  /** Codes "emailed" by otpOptions.sendOTP (the real one sends the «Código de acesso» email). */
  const sent: string[] = [];
  const db: Record<string, Record<string, unknown>[]> = {
    user: [
      {
        id: USER_ID,
        name: "Gestão",
        email: EMAIL,
        emailVerified: true,
        image: null,
        role,
        mustChangePassword: false,
        active: true,
        twoFactorEnabled: false,
        createdAt: now,
        updatedAt: now,
      },
    ],
    account: [{ id: "acc_2fa", createdAt: now, updatedAt: now, ...credentialAccountFields(USER_ID, await hashPassword(PASSWORD)) }],
    session: [],
    verification: [],
    twoFactor: [],
  };
  const auth = betterAuth({
    database: memoryAdapter(db),
    secret: "test-secret-with-at-least-32-characters-xx",
    baseURL: "http://localhost:3000",
    emailAndPassword: authEmailPassword,
    session: { additionalFields: { authMethod: { type: "string", required: false, input: false } } },
    user: {
      additionalFields: {
        role: { type: "string", required: false, input: false },
        mustChangePassword: { type: "boolean", required: false, input: false },
        active: { type: "boolean", required: false, defaultValue: true, input: false },
      },
    },
    // Same hooks as auth.ts for what this test covers.
    databaseHooks: { session: { create: { before: (session, ctx) => stampSessionAuthMethod(session, ctx) } } },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/two-factor/disable") return;
        const current = await getSessionFromCtx(ctx).catch(() => null);
        assertTwoFactorMayBeDisabled((current?.user as { role?: string } | undefined)?.role);
      }),
    },
    plugins: [
      twoFactor({
        ...authTwoFactorOptions,
        otpOptions: { ...authTwoFactorOptions.otpOptions, sendOTP: ({ otp }) => void sent.push(otp) },
      }),
    ],
  });
  return { auth, db, sent };
}

async function pendingFor(auth: Awaited<ReturnType<typeof buildAuth>>["auth"], headers: Headers) {
  const current = await auth.api.getSession({ headers });
  const user = current?.user as { role?: string; twoFactorEnabled?: boolean } | undefined;
  return pendingSecondFactor({
    role: user?.role,
    twoFactorEnabled: user?.twoFactorEnabled,
    authMethod: (current?.session as { authMethod?: string } | undefined)?.authMethod,
  });
}

describe("second factor with the real twoFactor plugin", () => {
  it("password session → setup → TOTP verified → backoffice; then every password sign-in needs the code", async () => {
    const { auth, db } = await buildAuth();
    const signIn = await auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD }, returnHeaders: true });
    let headers = cookiesFrom(signIn.headers);
    expect(await pendingFor(auth, headers)).toBe("setup");
    expect(db.session!.at(-1)).toMatchObject({ authMethod: "password" });

    const enabled = await auth.api.enableTwoFactor({ body: { password: PASSWORD }, headers });
    if (!("totpURI" in enabled)) throw new Error("expected a TOTP setup");
    expect(enabled.totpURI).toMatch(/^otpauth:\/\/totp\/VH%20Team%20Fighters:/);
    expect(enabled.backupCodes).toHaveLength(10);
    // Stored encrypted, never as the plain secret or codes.
    const stored = db.twoFactor![0]!;
    expect(stored.secret).not.toBe(new URL(enabled.totpURI).searchParams.get("secret"));
    expect(String(stored.backupCodes)).not.toContain(enabled.backupCodes[0]);

    const verified = await auth.api.verifyTOTP({ body: { code: totpFrom(enabled.totpURI) }, headers, returnHeaders: true });
    headers = cookiesFrom(verified.headers, new Map(headers.get("cookie")!.split("; ").map((c) => c.split("=") as [string, string])));
    expect(await pendingFor(auth, headers)).toBeNull();
    expect(db.user![0]).toMatchObject({ twoFactorEnabled: true });

    // Next sign-in: no session until the code.
    const again = await auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD }, returnHeaders: true });
    expect(again.response).toMatchObject({ twoFactorRedirect: true });
    const pendingCookies = cookiesFrom(again.headers);
    expect(await auth.api.getSession({ headers: pendingCookies })).toBeNull();
    const code = await auth.api.verifyTOTP({
      body: { code: totpFrom(enabled.totpURI) },
      headers: pendingCookies,
      returnHeaders: true,
    });
    const after = cookiesFrom(code.headers);
    expect(await pendingFor(auth, after)).toBeNull();
    expect(db.session!.at(-1)).toMatchObject({ authMethod: "second-factor" });

    // A backup code also works, once.
    const third = await auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD }, returnHeaders: true });
    const backup = await auth.api.verifyBackupCode({
      body: { code: enabled.backupCodes[0]! },
      headers: cookiesFrom(third.headers),
      returnHeaders: true,
    });
    expect(await pendingFor(auth, cookiesFrom(backup.headers))).toBeNull();
    const fourth = await auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD }, returnHeaders: true });
    await expect(
      auth.api.verifyBackupCode({ body: { code: enabled.backupCodes[0]! }, headers: cookiesFrom(fourth.headers) }),
    ).rejects.toThrow();

    // Management roles cannot switch it off.
    await expect(auth.api.disableTwoFactor({ body: { password: PASSWORD }, headers: after })).rejects.toThrow(
      TWO_FACTOR_MANDATORY_MESSAGE,
    );
    expect(db.user![0]).toMatchObject({ twoFactorEnabled: true });
  }, 30_000);

  it("a wrong code never opens a session", async () => {
    const { auth } = await buildAuth();
    const signIn = await auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD }, returnHeaders: true });
    const headers = cookiesFrom(signIn.headers);
    const enabled = await auth.api.enableTwoFactor({ body: { password: PASSWORD }, headers });
    if (!("totpURI" in enabled)) throw new Error("expected a TOTP setup");
    const wrong = totpFrom(enabled.totpURI) === "000000" ? "111111" : "000000";
    await expect(auth.api.verifyTOTP({ body: { code: wrong }, headers })).rejects.toThrow();
    expect(await pendingFor(auth, headers)).toBe("setup");
  }, 30_000);

  it("email code: turns the second factor on without an app, then works at every sign-in", async () => {
    const { auth, db, sent } = await buildAuth();
    const signIn = await auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD }, returnHeaders: true });
    let headers = cookiesFrom(signIn.headers);
    expect(await pendingFor(auth, headers)).toBe("setup");

    await auth.api.sendTwoFactorOTP({ body: {}, headers });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatch(/^\d{6}$/);
    // Stored hashed: the plain code is not in the verification table.
    expect(JSON.stringify(db.verification)).not.toContain(sent[0]);

    const verified = await auth.api.verifyTwoFactorOTP({ body: { code: sent[0]! }, headers, returnHeaders: true });
    headers = cookiesFrom(verified.headers);
    expect(db.user![0]).toMatchObject({ twoFactorEnabled: true });
    expect(db.twoFactor).toHaveLength(0); // no TOTP secret was created
    expect(await pendingFor(auth, headers)).toBeNull();
    expect(db.session!.at(-1)).toMatchObject({ authMethod: "second-factor" });

    // Next sign-in: no session until the emailed code.
    const again = await auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD }, returnHeaders: true });
    expect(again.response).toMatchObject({ twoFactorRedirect: true });
    const pending = cookiesFrom(again.headers);
    await auth.api.sendTwoFactorOTP({ body: {}, headers: pending });
    const code = await auth.api.verifyTwoFactorOTP({ body: { code: sent[1]! }, headers: pending, returnHeaders: true });
    expect(await pendingFor(auth, cookiesFrom(code.headers))).toBeNull();
    expect(db.session!.at(-1)).toMatchObject({ authMethod: "second-factor" });

    // Single use.
    const third = await auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD }, returnHeaders: true });
    await expect(
      auth.api.verifyTwoFactorOTP({ body: { code: sent[1]! }, headers: cookiesFrom(third.headers) }),
    ).rejects.toThrow();
  }, 30_000);

  it("email code: a wrong code never opens a session and the code dies after 5 wrong tries", async () => {
    const { auth, sent } = await buildAuth();
    const signIn = await auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD }, returnHeaders: true });
    const headers = cookiesFrom(signIn.headers);
    await auth.api.sendTwoFactorOTP({ body: {}, headers });
    const wrong = sent[0] === "000000" ? "111111" : "000000";
    for (let i = 0; i < authTwoFactorOptions.otpOptions.allowedAttempts; i++) {
      await expect(auth.api.verifyTwoFactorOTP({ body: { code: wrong }, headers })).rejects.toThrow();
    }
    expect(await pendingFor(auth, headers)).toBe("setup");
    // Even the right code is refused now: a new one must be asked for.
    await expect(auth.api.verifyTwoFactorOTP({ body: { code: sent[0]! }, headers })).rejects.toThrow();
  }, 30_000);

  it("email code: an account with the app can also choose the email at sign-in", async () => {
    const { auth, db, sent } = await buildAuth();
    const signIn = await auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD }, returnHeaders: true });
    const headers = cookiesFrom(signIn.headers);
    const enabled = await auth.api.enableTwoFactor({ body: { password: PASSWORD }, headers });
    if (!("totpURI" in enabled)) throw new Error("expected a TOTP setup");
    await auth.api.verifyTOTP({ body: { code: totpFrom(enabled.totpURI) }, headers });

    const again = await auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD }, returnHeaders: true });
    const pending = cookiesFrom(again.headers);
    await auth.api.sendTwoFactorOTP({ body: {}, headers: pending });
    const code = await auth.api.verifyTwoFactorOTP({ body: { code: sent.at(-1)! }, headers: pending, returnHeaders: true });
    expect(await pendingFor(auth, cookiesFrom(code.headers))).toBeNull();
    expect(db.session!.at(-1)).toMatchObject({ authMethod: "second-factor" });
  }, 30_000);

  it("an EDITOR may turn it off", async () => {
    const { auth, db } = await buildAuth("EDITOR");
    const signIn = await auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD }, returnHeaders: true });
    let headers = cookiesFrom(signIn.headers);
    expect(await pendingFor(auth, headers)).toBeNull();
    const enabled = await auth.api.enableTwoFactor({ body: { password: PASSWORD }, headers });
    if (!("totpURI" in enabled)) throw new Error("expected a TOTP setup");
    const verified = await auth.api.verifyTOTP({ body: { code: totpFrom(enabled.totpURI) }, headers, returnHeaders: true });
    headers = cookiesFrom(verified.headers);
    await auth.api.disableTwoFactor({ body: { password: PASSWORD }, headers });
    expect(db.user![0]).toMatchObject({ twoFactorEnabled: false });
  }, 30_000);
});
