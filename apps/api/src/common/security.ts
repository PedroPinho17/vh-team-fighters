import type { NextFunction, Request, Response } from "express";
import helmet, { type HelmetOptions } from "helmet";

/**
 * Helmet options for the API. It only serves JSON / file downloads, never HTML, so the
 * CSP denies everything and the API can never be framed.
 */
export const API_HELMET_OPTIONS: Readonly<HelmetOptions> = {
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'none'"],
      baseUri: ["'none'"],
      formAction: ["'none'"],
      frameAncestors: ["'none'"],
    },
  },
  frameguard: { action: "deny" },
  // Stricter than strict-origin-when-cross-origin: API responses never need a referrer.
  referrerPolicy: { policy: "no-referrer" },
  hsts: { maxAge: 31_536_000, includeSubDomains: true },
};

/** Browser features the API never needs. */
export const API_PERMISSIONS_POLICY =
  "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()";

export function permissionsPolicy(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader("Permissions-Policy", API_PERMISSIONS_POLICY);
  next();
}

/**
 * Origins allowed to call the API with credentials. Never "*": in production only the
 * site's own URL; a wildcard there is a misconfiguration and stops the boot.
 */
export function resolveCorsOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const appUrl = env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
  if (env.NODE_ENV === "production") {
    if (appUrl === "*" || appUrl.includes("*")) {
      throw new Error("NEXT_PUBLIC_APP_URL não pode ser * em produção (CORS com credenciais).");
    }
    return [appUrl];
  }
  return [...new Set([appUrl, "http://localhost:3000", "http://localhost:3001"])].filter(
    (o) => !o.includes("*"),
  );
}

/**
 * Disables X-Powered-By and mounts Helmet plus Permissions-Policy on the Express app.
 * Call it before any other middleware (Better Auth included) so every response gets them.
 */
export function applyApiSecurityHeaders(app: {
  disable: (setting: string) => unknown;
  use: (fn: (req: Request, res: Response, next: NextFunction) => void) => unknown;
}): void {
  app.disable("x-powered-by");
  app.use(helmet(API_HELMET_OPTIONS));
  app.use(permissionsPolicy);
}
