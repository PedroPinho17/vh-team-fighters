process.env.TZ = "UTC";

import "reflect-metadata";
import "./env";
import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Request, Response } from "express";
import helmet from "helmet";
import { toNodeHandler } from "better-auth/node";
import * as Sentry from "@sentry/nestjs";
import { AppModule } from "./app.module";
import { configureBodyParsers } from "./common/body-parsers";
import { QueryFailedExceptionFilter } from "./common/db-errors";
import { auth } from "./auth/auth";
import { assertProductionEnv, resolveTrustProxyHops } from "./env";
import { SlidingWindowRateLimiter, clientIp } from "./common/rate-limit";
import { mountAuthIpMiddleware } from "./auth/auth-ip.middleware";
import { applyApiSecurityHeaders, resolveCorsOrigins } from "./common/security";

async function bootstrap() {
  assertProductionEnv();

  if (process.env.SENTRY_DSN) {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      tracesSampleRate: 0.1,
    });
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });

  // SIGTERM/SIGINT → onApplicationShutdown (TypeORM DataSource, Better Auth pool, BullMQ).
  app.enableShutdownHooks();

  const trustProxyHops = resolveTrustProxyHops();
  app.set("trust proxy", trustProxyHops);

  // Security headers and CORS run first, so /api/auth/* gets them too (Better Auth is
  // mounted as plain Express middleware and would otherwise skip them). Then
  // mountAuthIpMiddleware stamps x-vh-client-ip on every request and dispatches
  // /api/auth/* to Better Auth (incl. sign-in limiter), before body parsers and Nest
  // routes such as /api/me/*.
  const expressApp = app.getHttpAdapter().getInstance();
  applyApiSecurityHeaders(expressApp);

  // Explicit allow-list with credentials; never "*" (resolveCorsOrigins throws on it in production).
  app.enableCors({
    origin: resolveCorsOrigins(),
    credentials: true,
  });

  const authLimiter = new SlidingWindowRateLimiter(20, 15 * 60 * 1000);
  const authHandler = toNodeHandler(auth);
  mountAuthIpMiddleware(expressApp, (req: Request, res: Response) => {
    if (
      req.method === "POST" &&
      (req.path.includes("sign-in") || req.path.includes("sign-up"))
    ) {
      const ip = clientIp(req);
      if (!authLimiter.allow(`auth:${ip}`)) {
        res.status(429).json({ message: "Demasiados pedidos. Tenta mais tarde." });
        return;
      }
    }
    return authHandler(req, res);
  });

  configureBodyParsers(expressApp);

  app.useGlobalFilters(new QueryFailedExceptionFilter(app.getHttpAdapter()));

  const { validationExceptionFactory } = await import("./validation-messages");
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      exceptionFactory: validationExceptionFactory,
    }),
  );

  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
  console.log(`API listening on http://localhost:${port}`);
}

void bootstrap();
