import type { Request, Response } from "express";
import { CLIENT_IP_HEADER, clientIp } from "../common/rate-limit";

type AuthHandler = (req: Request, res: Response) => unknown;

/**
 * Mounts Better Auth under `/api/auth` after stamping a trusted client IP header.
 * Express (trust proxy = hops) is the only component that interprets X-Forwarded-For;
 * Better Auth only reads {@link CLIENT_IP_HEADER}, which we overwrite on every request.
 */
export function mountAuthIpMiddleware(
  app: { use: (fn: (req: Request, res: Response, next: () => void) => void) => void },
  hops: number,
  handler: AuthHandler,
): void {
  void hops; // hops are applied via Express `trust proxy` in main.ts before this runs
  app.use((req: Request, res: Response, next: () => void) => {
    if (!req.path.startsWith("/api/auth")) return next();
    delete req.headers[CLIENT_IP_HEADER];
    req.headers[CLIENT_IP_HEADER] = clientIp(req);
    return handler(req, res);
  });
}
