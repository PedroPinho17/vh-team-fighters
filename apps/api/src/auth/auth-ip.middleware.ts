import type { Request, Response } from "express";
import { CLIENT_IP_HEADER, clientIp } from "../common/rate-limit";

type AuthHandler = (req: Request, res: Response) => unknown;

/**
 * Stamps a trusted client IP on every request, then mounts Better Auth under `/api/auth`.
 * Express (`trust proxy`) is the only component that interprets X-Forwarded-For;
 * Better Auth (and auth.api.* via fromNodeHeaders) only read {@link CLIENT_IP_HEADER}.
 */
export function mountAuthIpMiddleware(
  app: { use: (fn: (req: Request, res: Response, next: () => void) => void) => void },
  handler: AuthHandler,
): void {
  app.use((req: Request, res: Response, next: () => void) => {
    delete req.headers[CLIENT_IP_HEADER];
    req.headers[CLIENT_IP_HEADER] = clientIp(req);

    const path = req.path;
    if (path === "/api/auth" || path.startsWith("/api/auth/")) {
      return handler(req, res);
    }
    return next();
  });
}
