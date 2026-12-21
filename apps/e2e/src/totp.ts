import { generateSync } from "otplib";

/**
 * TOTP secret of the E2E admin (base32). It exists only in this package: the global setup
 * stores it (encrypted with the test-only Better Auth secret) and the tests generate the
 * codes with otplib. It is never in the app code or in .env.example.
 */
export const E2E_TOTP_SECRET = "E2ETESTADMINTOTPSECRETONLYFORPLW";

const PERIOD_SECONDS = 30;

/** Current 6-digit code. */
export function totpCode(): string {
  return generateSync({ secret: E2E_TOTP_SECRET });
}

/**
 * A code that stays valid for a few more seconds: near the end of a 30 s window, wait for
 * the next one so a slow form submit never sends an expired code.
 */
export async function freshTotpCode(minSecondsLeft = 6): Promise<string> {
  const left = PERIOD_SECONDS - (Math.floor(Date.now() / 1000) % PERIOD_SECONDS);
  if (left < minSecondsLeft) await new Promise((r) => setTimeout(r, left * 1000 + 250));
  return totpCode();
}
