import { createAuthClient } from "better-auth/react";
import { passkeyClient } from "@better-auth/passkey/client";
import { twoFactorClient } from "better-auth/client/plugins";

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export const authClient = createAuthClient({
  // Same origin as the site — /api/auth is proxied to Nest
  baseURL: typeof window !== "undefined" ? window.location.origin : appUrl,
  // The sign-in form asks for the code itself (no redirect).
  plugins: [passkeyClient(), twoFactorClient()],
});
