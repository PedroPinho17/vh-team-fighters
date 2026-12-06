import { Logger } from "@nestjs/common";
import Redis from "ioredis";
import { REDIS_CLIENT_OPTIONS } from "../redis/redis.service";
import { authPasswordResetEmailThrottle } from "./auth.config";

/** Same body Better Auth returns for request-password-reset (known or unknown email). */
export const PASSWORD_RESET_GENERIC = {
  status: true as const,
  message: "If this email exists in our system, check your email for the reset link",
};

const logger = new Logger("PasswordResetThrottle");

export function passwordResetEmailKey(email: string): string {
  return `auth:pwd-reset:${email.trim().toLowerCase()}`;
}

type Counter = {
  incr: (key: string) => Promise<number>;
  expire: (key: string, seconds: number) => Promise<number>;
};

/** True when this email is still inside the window. The first hit starts the TTL. */
export async function passwordResetEmailAllowed(
  redis: Counter,
  email: string,
  limit: { max: number; windowSeconds: number } = authPasswordResetEmailThrottle,
): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return true;
  const key = passwordResetEmailKey(normalized);
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, limit.windowSeconds);
  return count <= limit.max;
}

let client: Redis | undefined;

function getRedis(): Redis {
  if (!client) {
    client = new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379", {
      ...REDIS_CLIENT_OPTIONS,
      lazyConnect: true,
    });
    client.on("error", (error: Error) => {
      logger.error(`Redis do limite de reposição: ${error.message}`);
    });
  }
  return client;
}

/**
 * Counts one attempt. Redis errors allow the request (the IP limit still applies)
 * and are logged; they must not change the HTTP status in a way that reveals accounts.
 */
export async function consumePasswordResetEmailAttempt(email: string): Promise<boolean> {
  try {
    return await passwordResetEmailAllowed(getRedis(), email);
  } catch (error) {
    logger.error(
      `Não foi possível contar o pedido de reposição: ${error instanceof Error ? error.message : String(error)}`,
    );
    return true;
  }
}
