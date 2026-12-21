import { expect, test as setup } from "@playwright/test";
import { ADMIN, ADMIN_STATE, WEB_URL } from "../src/env";
import { freshTotpCode } from "../src/totp";

/**
 * Signs the test admin in once (password, then the TOTP code) through the same Better Auth
 * endpoints the login page uses, and keeps the session for the backoffice flows.
 * The login page itself is covered by login.spec.ts.
 */
setup("admin de teste inicia sessão com palavra-passe e TOTP", async ({ request }) => {
  const headers = { Origin: WEB_URL };
  const signIn = await request.post("/api/auth/sign-in/email", {
    headers,
    data: { email: ADMIN.email, password: ADMIN.password, rememberMe: true },
  });
  expect(signIn.ok(), await signIn.text()).toBe(true);
  expect(await signIn.json()).toMatchObject({ twoFactorRedirect: true });

  const verify = await request.post("/api/auth/two-factor/verify-totp", {
    headers,
    data: { code: await freshTotpCode() },
  });
  expect(verify.ok(), await verify.text()).toBe(true);

  await request.storageState({ path: ADMIN_STATE });
});
