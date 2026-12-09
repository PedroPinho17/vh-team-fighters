import { Injectable } from "@nestjs/common";
import webpush from "web-push";
import type { VapidConfig } from "./push.config";
import type { PushPayload } from "./push.constants";

export type PushTarget = { endpoint: string; p256dh: string; auth: string };

export type PushSendResult =
  | { ok: true }
  /** gone: the push service says the subscription no longer exists (404 / 410): delete it. */
  | { ok: false; gone: boolean; statusCode: number | null; message: string };

/** Seconds the push service keeps an undelivered message (phone off, no network). */
export const PUSH_TTL_SECONDS = 24 * 60 * 60;

/**
 * Thin wrapper over the `web-push` package (VAPID + RFC 8291 payload encryption), so the
 * service and the worker can be tested without network.
 */
@Injectable()
export class PushSender {
  async send(target: PushTarget, payload: PushPayload, vapid: VapidConfig): Promise<PushSendResult> {
    try {
      await webpush.sendNotification(
        { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
        JSON.stringify(payload),
        {
          vapidDetails: { subject: vapid.subject, publicKey: vapid.publicKey, privateKey: vapid.privateKey },
          TTL: PUSH_TTL_SECONDS,
          urgency: "normal",
          timeout: 10_000,
        },
      );
      return { ok: true };
    } catch (error) {
      const statusCode = (error as { statusCode?: unknown })?.statusCode;
      const code = typeof statusCode === "number" ? statusCode : null;
      return {
        ok: false,
        gone: code === 404 || code === 410,
        statusCode: code,
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
