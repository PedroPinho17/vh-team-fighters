import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  type OnModuleInit,
} from "@nestjs/common";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import { DataSource, In, Repository } from "typeorm";
import { PushSubscription } from "@vh/database";
import { RedisRateLimiter } from "../common/rate-limit";
import { RedisService } from "../redis/redis.service";
import { isAllowedPushEndpoint, vapidConfig, vapidProblem, type VapidConfig } from "./push.config";
import {
  MAX_DEVICES_PER_USER,
  PUSH_BODY_MAX,
  PUSH_TEST_RATE_LIMIT,
  PUSH_TITLE_MAX,
  type PushPayload,
} from "./push.constants";
import { PushSender } from "./push-sender";
import type { PushSubscribeDto } from "./push.dto";
import { getBrandConfig } from "@vh/shared";

export const PUSH_DISABLED_MESSAGE =
  "As notificações no dispositivo não estão configuradas neste servidor.";

export type DeliveryResult = { sent: number; failed: number; removed: number; errors: string[] };

/** Short, readable device label from the User-Agent (no full string is shown). */
export function deviceLabel(userAgent: string | null | undefined): string {
  const ua = userAgent ?? "";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /SamsungBrowser\//.test(ua)
        ? "Samsung Internet"
        : /Firefox\//.test(ua)
          ? "Firefox"
          : /Chrome\//.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua)
              ? "Safari"
              : "Browser";
  const os = /iPhone|iPad|iPod/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac OS X|Macintosh/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "";
  return os ? `${browser} · ${os}` : browser;
}

/** Fit the payload to what a lock screen shows (and to the push size limit). */
export function clampPayload(p: PushPayload): PushPayload {
  const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
  return {
    ...p,
    title: cut(p.title.trim(), PUSH_TITLE_MAX),
    body: cut(p.body.replace(/\s+/g, " ").trim(), PUSH_BODY_MAX),
    url: p.url.startsWith("/") && !p.url.startsWith("//") ? p.url : "/admin",
  };
}

/**
 * «Notificações no dispositivo»: Web Push subscriptions of signed-in backoffice users and
 * delivery to them. Subscriptions that the push service reports as gone (404 / 410) are
 * deleted on the spot.
 */
@Injectable()
export class PushService implements OnModuleInit {
  private readonly logger = new Logger(PushService.name);
  private testLimiter!: RedisRateLimiter;

  constructor(
    @InjectRepository(PushSubscription) private readonly subscriptions: Repository<PushSubscription>,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(PushSender) private readonly sender: PushSender,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  onModuleInit(): void {
    this.testLimiter = new RedisRateLimiter(
      this.redis.client,
      PUSH_TEST_RATE_LIMIT.limit,
      PUSH_TEST_RATE_LIMIT.windowMs,
      "rl:push-test",
    );
    const problem = vapidProblem();
    if (problem) this.logger.log(problem);
  }

  /** VAPID keys are set: the feature exists. */
  isEnabled(): boolean {
    return vapidConfig() !== null;
  }

  private requireVapid(): VapidConfig {
    const vapid = vapidConfig();
    if (!vapid) throw new ServiceUnavailableException(PUSH_DISABLED_MESSAGE);
    return vapid;
  }

  /** What the profile page needs: is it on, the public key, and my devices. */
  async status(userId: string) {
    const vapid = vapidConfig();
    if (!vapid) return { enabled: false, publicKey: null, devices: [] };
    const rows = await this.subscriptions.find({ where: { userId }, order: { createdAt: "DESC" } });
    return {
      enabled: true,
      publicKey: vapid.publicKey,
      devices: rows.map((r) => ({
        id: r.id,
        label: deviceLabel(r.userAgent),
        endpoint: r.endpoint,
        createdAt: r.createdAt,
        lastUsedAt: r.lastUsedAt,
      })),
    };
  }

  /**
   * Save this browser's subscription for the user. The endpoint is unique: if the same
   * browser was subscribed under another account, it now belongs to this one.
   */
  async subscribe(userId: string, dto: PushSubscribeDto, userAgent: string | null) {
    this.requireVapid();
    const endpoint = dto.endpoint.trim();
    if (!isAllowedPushEndpoint(endpoint)) {
      throw new BadRequestException("Este navegador usa um serviço de notificações não suportado.");
    }
    const ua = userAgent ? userAgent.slice(0, 300) : null;
    const existing = await this.subscriptions.findOne({ where: { endpoint } });
    if (existing) {
      await this.subscriptions.update(
        { id: existing.id },
        { userId, p256dh: dto.keys.p256dh, auth: dto.keys.auth, userAgent: ua },
      );
    } else {
      await this.subscriptions.save(
        this.subscriptions.create({
          userId,
          endpoint,
          p256dh: dto.keys.p256dh,
          auth: dto.keys.auth,
          userAgent: ua,
          lastUsedAt: null,
        }),
      );
    }
    await this.trimDevices(userId);
    return this.status(userId);
  }

  /** Forget this browser (only the caller's own subscription). */
  async unsubscribe(userId: string, endpoint: string) {
    const res = await this.subscriptions.delete({ userId, endpoint: endpoint.trim() });
    return { removed: res.affected ?? 0 };
  }

  /** «Enviar teste»: one push to every device of the signed-in user. */
  async sendTest(userId: string): Promise<DeliveryResult> {
    const vapid = this.requireVapid();
    if (!(await this.testLimiter.allow(userId))) {
      throw new HttpException(
        "Demasiados testes seguidos. Espera uns minutos antes de tentar outra vez.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const rows = await this.subscriptions.find({ where: { userId } });
    if (!rows.length) {
      throw new BadRequestException("Ainda não ativaste as notificações em nenhum dispositivo.");
    }
    return this.deliver(
      rows,
      {
        title: getBrandConfig().clubName,
        body: "Notificação de teste: este dispositivo vai receber os avisos da app.",
        url: "/admin/perfil",
        tag: "vh-push-test",
      },
      vapid,
    );
  }

  /** Send to every device of these users; returns what happened. */
  async sendToUsers(userIds: string[], payload: PushPayload): Promise<DeliveryResult> {
    const vapid = this.requireVapid();
    if (!userIds.length) return { sent: 0, failed: 0, removed: 0, errors: [] };
    const rows = await this.subscriptions.find({ where: { userId: In([...new Set(userIds)]) } });
    return this.deliver(rows, payload, vapid);
  }

  /**
   * Active backoffice users with at least one device, by lower-cased email. An athlete is
   * reached in the app only when their contact email (own or guardian's) is the email of
   * such a user: athletes themselves do not sign in.
   */
  async usersWithDevicesByEmail(emails: string[]): Promise<Map<string, string[]>> {
    const out = new Map<string, string[]>();
    const wanted = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))];
    if (!wanted.length || !this.isEnabled()) return out;
    const rows: Array<{ email: string; id: string }> = await this.dataSource.query(
      `SELECT lower(u.email) AS email, u.id
       FROM "user" u
       WHERE lower(u.email) = ANY($1)
         AND u.active = true
         AND u.role <> 'NONE'
         AND EXISTS (SELECT 1 FROM "push_subscription" s WHERE s."userId" = u.id)`,
      [wanted],
    );
    for (const r of rows ?? []) {
      const list = out.get(r.email) ?? [];
      list.push(r.id);
      out.set(r.email, list);
    }
    return out;
  }

  private async deliver(
    rows: PushSubscription[],
    payload: PushPayload,
    vapid: VapidConfig,
  ): Promise<DeliveryResult> {
    const result: DeliveryResult = { sent: 0, failed: 0, removed: 0, errors: [] };
    const clamped = clampPayload(payload);
    for (const row of rows) {
      const out = await this.sender.send(row, clamped, vapid);
      if (out.ok) {
        result.sent += 1;
        await this.subscriptions.update({ id: row.id }, { lastUsedAt: new Date() });
        continue;
      }
      if (out.gone) {
        result.removed += 1;
        await this.subscriptions.delete({ id: row.id });
        continue;
      }
      result.failed += 1;
      result.errors.push(out.statusCode ? `HTTP ${out.statusCode}` : out.message.slice(0, 200));
      this.logger.warn(`Push to device ${row.id} failed: ${out.statusCode ?? out.message}`);
    }
    return result;
  }

  private async trimDevices(userId: string) {
    const rows = await this.subscriptions.find({ where: { userId }, select: ["id", "createdAt", "lastUsedAt"] });
    if (rows.length <= MAX_DEVICES_PER_USER) return;
    const ordered = [...rows].sort(
      (a, b) =>
        (a.lastUsedAt ?? a.createdAt).getTime() - (b.lastUsedAt ?? b.createdAt).getTime(),
    );
    const drop = ordered.slice(0, rows.length - MAX_DEVICES_PER_USER).map((r) => r.id);
    if (drop.length) await this.subscriptions.delete({ id: In(drop) });
  }
}
