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
import { InjectQueue } from "@nestjs/bullmq";
import { InjectRepository } from "@nestjs/typeorm";
import type { Queue } from "bullmq";
import { Repository } from "typeorm";
import { PublicPushSubscription } from "@vh/database";
import { RedisRateLimiter } from "../common/rate-limit";
import { ModulesService } from "../modules/modules.service";
import { RedisService } from "../redis/redis.service";
import { isAllowedPushEndpoint, vapidConfig } from "./push.config";
import {
  PUBLIC_PUSH_JOB,
  PUBLIC_PUSH_JOB_OPTIONS,
  PUBLIC_PUSH_QUEUE,
  PUBLIC_PUSH_RATE_LIMIT,
  type PublicPushJobData,
  type PublicPushKind,
  type PublicPushTopic,
} from "./public-push.constants";
import { parsePushLocale } from "./public-push.copy";
import type { PublicPushSubscribeDto } from "./public-push.dto";

export type PublicPushTopics = Record<PublicPushTopic, boolean>;

/** GET /api/public/push: is it on, the key to subscribe with, and which topics exist. */
export type PublicPushStatus = {
  enabled: boolean;
  publicKey: string | null;
  topics: PublicPushTopics;
};

/** This browser's choices, or `subscribed: false` when the server does not know it. */
export type PublicPushPreferences =
  | { subscribed: false }
  | { subscribed: true; topics: PublicPushTopics; locale: string };

const NO_TOPICS: PublicPushTopics = { events: false, news: false, association: false };

/**
 * Public notifications: visitors choose topics (events, news, association) without an
 * account; publishing an item of a followed topic announces it once, a few minutes later
 * (see PublicPushProcessor). Off when the VAPID keys are missing or every topic's module is.
 */
@Injectable()
export class PublicPushService implements OnModuleInit {
  private readonly logger = new Logger(PublicPushService.name);
  private limiter!: RedisRateLimiter;

  constructor(
    @InjectRepository(PublicPushSubscription)
    private readonly subscriptions: Repository<PublicPushSubscription>,
    @InjectQueue(PUBLIC_PUSH_QUEUE) private readonly queue: Queue<PublicPushJobData>,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  onModuleInit(): void {
    this.limiter = new RedisRateLimiter(
      this.redis.client,
      PUBLIC_PUSH_RATE_LIMIT.limit,
      PUBLIC_PUSH_RATE_LIMIT.windowMs,
      "rl:public-push",
    );
  }

  /** Topics whose module is on (a topic of a hidden module is never offered nor sent). */
  async availableTopics(): Promise<PublicPushTopics> {
    const [events, news, association] = await Promise.all([
      this.modules.isEnabled("events"),
      this.modules.isEnabled("news"),
      this.modules.isEnabled("association"),
    ]);
    return { events, news, association };
  }

  async status(): Promise<PublicPushStatus> {
    const vapid = vapidConfig();
    if (!vapid) return { enabled: false, publicKey: null, topics: NO_TOPICS };
    const topics = await this.availableTopics();
    const any = topics.events || topics.news || topics.association;
    return any
      ? { enabled: true, publicKey: vapid.publicKey, topics }
      : { enabled: false, publicKey: null, topics: NO_TOPICS };
  }

  async preferences(endpoint: string, ip: string): Promise<PublicPushPreferences> {
    await this.throttle(ip);
    const row = await this.subscriptions.findOne({ where: { endpoint: endpoint.trim() } });
    return row ? this.toPreferences(row) : { subscribed: false };
  }

  /**
   * Save this browser with its topics (creating or updating it). With every topic off the
   * browser is forgotten instead: a subscription that receives nothing is not kept.
   */
  async subscribe(dto: PublicPushSubscribeDto, ip: string): Promise<PublicPushPreferences> {
    await this.throttle(ip);
    if (!vapidConfig()) {
      throw new ServiceUnavailableException("As notificações não estão disponíveis neste site.");
    }
    const endpoint = dto.subscription.endpoint.trim();
    if (!isAllowedPushEndpoint(endpoint)) {
      throw new BadRequestException("Este navegador usa um serviço de notificações não suportado.");
    }
    const topics: PublicPushTopics = {
      events: dto.topics.events,
      news: dto.topics.news,
      association: dto.topics.association,
    };
    if (!topics.events && !topics.news && !topics.association) {
      await this.subscriptions.delete({ endpoint });
      return { subscribed: false };
    }
    const values = {
      p256dh: dto.subscription.keys.p256dh,
      auth: dto.subscription.keys.auth,
      ...topics,
      locale: parsePushLocale(dto.locale),
    };
    const existing = await this.subscriptions.findOne({ where: { endpoint } });
    const saved = existing
      ? await this.subscriptions.save(Object.assign(existing, values))
      : await this.subscriptions.save(this.subscriptions.create({ endpoint, ...values, lastUsedAt: null }));
    return this.toPreferences(saved);
  }

  /** Forget this browser. The browser's own subscription is left alone (it may also serve
   * the backoffice «Notificações no dispositivo»): without a row nothing is sent to it. */
  async unsubscribe(endpoint: string, ip: string): Promise<{ removed: number }> {
    await this.throttle(ip);
    const res = await this.subscriptions.delete({ endpoint: endpoint.trim() });
    return { removed: res.affected ?? 0 };
  }

  /**
   * Called after an item is saved published. Queues the announcement a few minutes ahead;
   * the job id makes repeated saves within that window one job. Never throws: saving the
   * item must not fail because of notifications.
   */
  async announce(kind: PublicPushKind, contentId: string): Promise<void> {
    if (!vapidConfig()) return;
    try {
      await this.queue.add(PUBLIC_PUSH_JOB, { kind, contentId }, { ...PUBLIC_PUSH_JOB_OPTIONS, jobId: `${kind}-${contentId}` });
    } catch (error) {
      this.logger.warn(
        `Could not queue the public notification for ${kind} ${contentId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private toPreferences(row: PublicPushSubscription): PublicPushPreferences {
    return {
      subscribed: true,
      topics: { events: row.events, news: row.news, association: row.association },
      locale: row.locale,
    };
  }

  private async throttle(ip: string) {
    if (!(await this.limiter.allow(ip))) {
      throw new HttpException(
        "Demasiados pedidos seguidos. Tenta outra vez daqui a uns minutos.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
