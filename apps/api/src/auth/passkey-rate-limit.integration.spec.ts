import { describe, expect, it } from "vitest";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { passkey } from "@better-auth/passkey";
import { authRateLimitRules } from "./auth.config";

/** Real Better Auth instance: the passkey sign-in route gets the sign-in limit, by path. */
function buildAuth() {
  return betterAuth({
    baseURL: "http://127.0.0.1:3001",
    secret: "test-secret-at-least-32-characters-long!!",
    database: memoryAdapter({ user: [], session: [], account: [], verification: [], passkey: [] }),
    plugins: [passkey({ rpID: "localhost", rpName: "VH", origin: "http://localhost:3000" })],
    rateLimit: { enabled: true, window: 60, max: 100, storage: "memory", customRules: { ...authRateLimitRules } },
    advanced: { ipAddress: { ipAddressHeaders: ["x-vh-client-ip"] } },
  });
}

async function post(auth: ReturnType<typeof buildAuth>, path: string, ip: string) {
  const res = await auth.handler(
    new Request(`http://127.0.0.1:3001/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000", "x-vh-client-ip": ip },
      body: JSON.stringify({ response: {} }),
    }),
  );
  return res.status;
}

describe("passkey sign-in rate limit", () => {
  it("/passkey/verify-authentication allows 3 tries per 10 s per IP, then 429", async () => {
    const auth = buildAuth();
    const statuses: number[] = [];
    for (let i = 0; i < 4; i += 1) statuses.push(await post(auth, "/passkey/verify-authentication", "203.0.113.7"));
    expect(statuses.slice(0, 3).every((s) => s !== 429)).toBe(true);
    expect(statuses[3]).toBe(429);
    // Another IP has its own bucket.
    expect(await post(auth, "/passkey/verify-authentication", "203.0.113.8")).not.toBe(429);
  });

  it("other passkey routes keep the general limit", async () => {
    const auth = buildAuth();
    const statuses: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      statuses.push(await post(auth, "/passkey/generate-authenticate-options", "203.0.113.9"));
    }
    expect(statuses).not.toContain(429);
  });
});
