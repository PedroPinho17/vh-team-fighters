import { randomUUID } from "node:crypto";
import { Inject, Logger } from "@nestjs/common";
import { Processor, WorkerHost } from "@nestjs/bullmq";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import type { Job } from "bullmq";
import { DataSource, In, MoreThan, Repository } from "typeorm";
import {
  AssociationPost,
  ContentTranslation,
  Event,
  Post,
  PublicPushDelivery,
  PublicPushSubscription,
} from "@vh/database";
import { ModulesService } from "../modules/modules.service";
import { vapidConfig, type VapidConfig } from "./push.config";
import type { PushPayload } from "./push.constants";
import { PushSender } from "./push-sender";
import { clampPayload } from "./push.service";
import {
  PUBLIC_PUSH_BATCH,
  PUBLIC_PUSH_CONCURRENCY,
  PUBLIC_PUSH_QUEUE,
  TOPIC_OF_KIND,
  type PublicPushJobData,
  type PublicPushKind,
} from "./public-push.constants";
import {
  buildPublicPushPayload,
  parsePushLocale,
  type AnnouncedContent,
  type PublicPushLocale,
  type StoredTranslation,
} from "./public-push.copy";

/** Module behind each kind (same keys as the topics). */
const MODULE_OF_KIND = { event: "events", news: "news", association: "association" } as const;

/** ContentTranslation.entityType of each kind. */
const TRANSLATION_TYPE: Record<PublicPushKind, string> = {
  event: "event",
  news: "post",
  association: "association_post",
};

/** An event that started more than this long ago is not news any more. */
const EVENT_GRACE_MS = 3 * 60 * 60 * 1000;
/** Association dates are days (stored at noon): today's night still counts. */
const ASSOCIATION_GRACE_MS = 24 * 60 * 60 * 1000;

export type AnnounceSummary = { sent: number; failed: number; removed: number };

/**
 * Announces one published item to the visitors who follow its topic, once. Reads the item
 * again (it may have been unpublished or deleted during the delay), skips past events, and
 * claims the unique delivery row before sending: whatever happens next, the item is never
 * announced twice. Gone subscriptions (404 / 410) are deleted on the spot.
 */
@Processor(PUBLIC_PUSH_QUEUE)
export class PublicPushProcessor extends WorkerHost {
  private readonly logger = new Logger(PublicPushProcessor.name);

  constructor(
    @InjectRepository(PublicPushSubscription)
    private readonly subscriptions: Repository<PublicPushSubscription>,
    @InjectRepository(PublicPushDelivery) private readonly deliveries: Repository<PublicPushDelivery>,
    @InjectRepository(Event) private readonly events: Repository<Event>,
    @InjectRepository(Post) private readonly posts: Repository<Post>,
    @InjectRepository(AssociationPost) private readonly associationPosts: Repository<AssociationPost>,
    @InjectRepository(ContentTranslation) private readonly translations: Repository<ContentTranslation>,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(PushSender) private readonly sender: PushSender,
  ) {
    super();
  }

  async process(job: Job<PublicPushJobData>): Promise<AnnounceSummary | null> {
    return this.announce(job.data.kind, job.data.contentId);
  }

  /** null when nothing was sent on purpose (off, unpublished, past, already announced). */
  async announce(kind: PublicPushKind, contentId: string, now = new Date()): Promise<AnnounceSummary | null> {
    const vapid = vapidConfig();
    if (!vapid) return null;
    if (!(await this.modules.isEnabled(MODULE_OF_KIND[kind]))) return null;
    const content = await this.load(kind, contentId, now);
    if (!content) return null;

    const deliveryId = await this.claim(kind, contentId);
    if (!deliveryId) return null;

    const summary = await this.sendToFollowers(content, vapid);
    await this.deliveries.update(
      { id: deliveryId },
      { sent: summary.sent, failed: summary.failed, removed: summary.removed, finishedAt: new Date() },
    );
    this.logger.log(
      `Public notification ${kind} ${contentId}: ${summary.sent} sent, ${summary.failed} failed, ${summary.removed} removed.`,
    );
    return summary;
  }

  /** The item if it is published and not in the past; else null. */
  async load(kind: PublicPushKind, id: string, now: Date): Promise<AnnouncedContent | null> {
    if (kind === "event") {
      const e = await this.events.findOneBy({ id, published: true });
      if (!e || e.date.getTime() < now.getTime() - EVENT_GRACE_MS) return null;
      return { kind, id: e.id, title: e.title, date: e.date, location: e.location, description: e.description };
    }
    if (kind === "news") {
      const p = await this.posts.findOneBy({ id, published: true });
      if (!p) return null;
      return { kind, id: p.id, title: p.title, slug: p.slug, excerpt: p.excerpt, body: p.body };
    }
    const a = await this.associationPosts.findOneBy({ id, published: true });
    if (!a) return null;
    if (a.eventDate && a.eventDate.getTime() < now.getTime() - ASSOCIATION_GRACE_MS) return null;
    return {
      kind,
      id: a.id,
      title: a.title,
      eventDate: a.eventDate,
      eventTimeLabel: a.eventTimeLabel,
      description: a.description,
    };
  }

  /** Insert the delivery row; its id, or null when this item was already announced. */
  private async claim(kind: PublicPushKind, contentId: string): Promise<string | null> {
    const rows: Array<{ id: string }> = await this.dataSource.query(
      `INSERT INTO "public_push_delivery" ("id", "kind", "contentId")
       VALUES ($1, $2, $3)
       ON CONFLICT ("kind", "contentId") DO NOTHING
       RETURNING "id"`,
      [randomUUID(), kind, contentId],
    );
    return rows?.[0]?.id ?? null;
  }

  private async sendToFollowers(content: AnnouncedContent, vapid: VapidConfig): Promise<AnnounceSummary> {
    const topic = TOPIC_OF_KIND[content.kind];
    const payloads = new Map<PublicPushLocale, PushPayload>();
    const payloadFor = async (locale: PublicPushLocale): Promise<PushPayload> => {
      const cached = payloads.get(locale);
      if (cached) return cached;
      const rows: StoredTranslation[] =
        locale === "pt"
          ? []
          : await this.translations.find({
              where: { entityType: TRANSLATION_TYPE[content.kind], entityId: content.id, locale },
              select: ["field", "value", "source", "sourceHash"],
            });
      const payload = clampPayload(buildPublicPushPayload(content, locale, rows));
      payloads.set(locale, payload);
      return payload;
    };

    const summary: AnnounceSummary = { sent: 0, failed: 0, removed: 0 };
    let lastId = "";
    for (;;) {
      const batch = await this.subscriptions.find({
        where: { [topic]: true, ...(lastId ? { id: MoreThan(lastId) } : {}) },
        order: { id: "ASC" },
        take: PUBLIC_PUSH_BATCH,
      });
      if (!batch.length) break;
      lastId = batch[batch.length - 1].id;

      const delivered: string[] = [];
      const gone: string[] = [];
      for (let i = 0; i < batch.length; i += PUBLIC_PUSH_CONCURRENCY) {
        const slice = batch.slice(i, i + PUBLIC_PUSH_CONCURRENCY);
        const results = await Promise.all(
          slice.map(async (row) => {
            const payload = await payloadFor(parsePushLocale(row.locale));
            return { row, out: await this.sender.send(row, payload, vapid) };
          }),
        );
        for (const { row, out } of results) {
          if (out.ok) delivered.push(row.id);
          else if (out.gone) gone.push(row.id);
          else summary.failed += 1;
        }
      }
      summary.sent += delivered.length;
      summary.removed += gone.length;
      if (delivered.length) await this.subscriptions.update({ id: In(delivered) }, { lastUsedAt: new Date() });
      if (gone.length) await this.subscriptions.delete({ id: In(gone) });
      if (batch.length < PUBLIC_PUSH_BATCH) break;
    }
    return summary;
  }
}
