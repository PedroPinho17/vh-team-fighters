import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BadRequestException, HttpException, ServiceUnavailableException } from "@nestjs/common";
import { hashSourceText } from "../content-translations/content-hash";
import { PushSender, type PushSendResult } from "./push-sender";
import { PUBLIC_PUSH_BATCH, PUBLIC_PUSH_JOB_OPTIONS, PUBLIC_PUSH_RATE_LIMIT } from "./public-push.constants";
import { buildPublicPushPayload, plainText, translatedField, type AnnouncedContent } from "./public-push.copy";
import { PublicPushProcessor } from "./public-push.processor";
import { PublicPushService } from "./public-push.service";

// Shape-valid fake keys (base64url, right lengths); never real secrets.
const VAPID = {
  VAPID_PUBLIC_KEY: "B" + "A".repeat(86),
  VAPID_PRIVATE_KEY: "C".repeat(43),
  VAPID_SUBJECT: "mailto:geral@vhteamfighters.pt",
};
const FCM = "https://fcm.googleapis.com/fcm/send/abc123";

function setVapid(on: boolean) {
  for (const [k, v] of Object.entries(VAPID)) {
    if (on) process.env[k] = v;
    else delete process.env[k];
  }
}

const keys = { p256dh: "BPk-" + "a".repeat(80), auth: "x".repeat(22) };
const allTopics = { events: true, news: true, association: true };

describe("public push copy", () => {
  const event: AnnouncedContent = {
    kind: "event",
    id: "ev1",
    title: "Gala VH",
    date: new Date("2026-12-19T20:30:00Z"),
    location: "Pavilhão de Lobão",
    description: null,
  };

  it("announces an event with its Lisbon date, place and page", () => {
    const p = buildPublicPushPayload(event, "pt");
    expect(p.title).toBe("Novo evento: Gala VH");
    expect(p.body).toContain("20:30");
    expect(p.body).toContain("Pavilhão de Lobão");
    expect(p.url).toBe("/eventos/ev1");
    expect(p.tag).toBe("vh-event-ev1");
    expect(p.lang).toBe("pt-PT");
  });

  it("speaks the subscriber's language, with translated text when it is current", () => {
    const rows = [
      { field: "title", value: "VH Gala", source: "deepl", sourceHash: hashSourceText("Gala VH") },
      { field: "location", value: "Old place", source: "deepl", sourceHash: hashSourceText("Outro sítio") },
    ];
    const p = buildPublicPushPayload(event, "en", rows);
    expect(p.title).toBe("New event: VH Gala");
    // A DeepL row made from older Portuguese is stale: the current Portuguese is used.
    expect(p.body).toContain("Pavilhão de Lobão");
    expect(p.lang).toBe("en-GB");
  });

  it("prefers a manual translation even when the Portuguese changed", () => {
    expect(
      translatedField("Gala VH", [{ field: "title", value: "Manual", source: "manual", sourceHash: "old" }], "title"),
    ).toBe("Manual");
    expect(translatedField(null, [], "title")).toBeNull();
  });

  it("uses the news excerpt, or the body as plain text, and links to the slug", () => {
    const news: AnnouncedContent = {
      kind: "news",
      id: "p1",
      title: "Campeões",
      slug: "campeoes-2026",
      excerpt: null,
      body: "## Título\n\nO **João** venceu. ![foto](x.jpg) [Ver](https://x.pt)",
    };
    const p = buildPublicPushPayload(news, "pt");
    expect(p.title).toBe("Notícia: Campeões");
    expect(p.body).toBe("Título O João venceu. Ver");
    expect(p.url).toBe("/noticias/campeoes-2026");
    expect(buildPublicPushPayload({ ...news, excerpt: "Resumo" }, "fr").body).toBe("Resumo");
  });

  it("announces an association night with its day and time label", () => {
    const night: AnnouncedContent = {
      kind: "association",
      id: "a1",
      title: "Noite da Francesinha",
      eventDate: new Date("2026-12-18T12:00:00Z"),
      eventTimeLabel: "a partir das 20h",
      description: "Reserva já o teu lugar.",
    };
    const p = buildPublicPushPayload(night, "pt");
    expect(p.title).toBe("Associação: Noite da Francesinha");
    expect(p.body).toMatch(/sexta-feira, 18 de dezembro · a partir das 20h — Reserva já o teu lugar\./);
    expect(p.url).toBe("/associacao#eventos");
  });

  it("strips Markdown to one line", () => {
    expect(plainText("> citação\n- item *um*\n\n1. dois")).toBe("citação item um dois");
  });
});

describe("PublicPushService", () => {
  let rows: Array<Record<string, unknown>>;
  const subscriptions = {
    findOne: vi.fn(async ({ where }: { where: { endpoint: string } }) => rows.find((r) => r.endpoint === where.endpoint) ?? null),
    create: vi.fn((x) => ({ ...x })),
    save: vi.fn(async (x: Record<string, unknown>) => {
      const i = rows.findIndex((r) => r.endpoint === x.endpoint);
      if (i >= 0) rows[i] = x;
      else rows.push({ id: `s${rows.length + 1}`, ...x });
      return rows.find((r) => r.endpoint === x.endpoint);
    }),
    delete: vi.fn(async ({ endpoint }: { endpoint: string }) => {
      const before = rows.length;
      rows = rows.filter((r) => r.endpoint !== endpoint);
      return { affected: before - rows.length };
    }),
  };
  const queue = { add: vi.fn() };
  const modules = { isEnabled: vi.fn(async (_key: string) => true) };
  let service: PublicPushService;

  beforeEach(() => {
    vi.clearAllMocks();
    rows = [];
    setVapid(true);
    modules.isEnabled.mockImplementation(async () => true);
    service = new PublicPushService(subscriptions as never, queue as never, modules as never, { client: null } as never);
    service.onModuleInit();
  });

  afterEach(() => setVapid(false));

  const dto = (topics = allTopics, endpoint = FCM, locale = "en") => ({
    subscription: { endpoint, keys },
    topics,
    locale,
  });

  it("is off without VAPID keys, and offers only the topics whose module is on", async () => {
    setVapid(false);
    expect(await service.status()).toEqual({
      enabled: false,
      publicKey: null,
      topics: { events: false, news: false, association: false },
    });
    setVapid(true);
    modules.isEnabled.mockImplementation(async (key: string) => key !== "news");
    expect(await service.status()).toEqual({
      enabled: true,
      publicKey: VAPID.VAPID_PUBLIC_KEY,
      topics: { events: true, news: false, association: true },
    });
    modules.isEnabled.mockImplementation(async () => false);
    expect((await service.status()).enabled).toBe(false);
  });

  it("subscribes, then updates the same browser's topics and language", async () => {
    expect(await service.subscribe(dto(), "1.1.1.1")).toEqual({
      subscribed: true,
      topics: allTopics,
      locale: "en",
    });
    const next = await service.subscribe(dto({ events: true, news: false, association: false }, FCM, "fr"), "1.1.1.1");
    expect(next).toEqual({ subscribed: true, topics: { events: true, news: false, association: false }, locale: "fr" });
    expect(rows).toHaveLength(1);
    expect(await service.preferences(FCM, "1.1.1.1")).toEqual(next);
  });

  it("forgets the browser when every topic is off", async () => {
    await service.subscribe(dto(), "1.1.1.1");
    const res = await service.subscribe(dto({ events: false, news: false, association: false }), "1.1.1.1");
    expect(res).toEqual({ subscribed: false });
    expect(rows).toHaveLength(0);
  });

  it("only accepts the browsers' push services (the server never calls another URL)", async () => {
    await expect(service.subscribe(dto(allTopics, "https://evil.example.com/x"), "1.1.1.1")).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.subscribe(dto(allTopics, "https://127.0.0.1/x"), "1.1.1.1")).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(rows).toHaveLength(0);
  });

  it("refuses to subscribe when push is not configured", async () => {
    setVapid(false);
    await expect(service.subscribe(dto(), "1.1.1.1")).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("rate-limits each IP across subscribe, preferences and unsubscribe", async () => {
    for (let i = 0; i < PUBLIC_PUSH_RATE_LIMIT.limit; i += 1) await service.preferences(FCM, "2.2.2.2");
    await expect(service.unsubscribe(FCM, "2.2.2.2")).rejects.toBeInstanceOf(HttpException);
    await expect(service.preferences(FCM, "3.3.3.3")).resolves.toEqual({ subscribed: false });
  });

  it("unsubscribe forgets only that browser", async () => {
    await service.subscribe(dto(), "1.1.1.1");
    await service.subscribe(dto(allTopics, "https://fcm.googleapis.com/fcm/send/other"), "1.1.1.1");
    expect(await service.unsubscribe(FCM, "1.1.1.1")).toEqual({ removed: 1 });
    expect(rows.map((r) => r.endpoint)).toEqual(["https://fcm.googleapis.com/fcm/send/other"]);
  });

  it("announce queues one delayed job per item, and never throws", async () => {
    await service.announce("event", "ev1");
    expect(queue.add).toHaveBeenCalledWith(
      "announce",
      { kind: "event", contentId: "ev1" },
      expect.objectContaining({ jobId: "event-ev1", delay: PUBLIC_PUSH_JOB_OPTIONS.delay, attempts: 1 }),
    );
    queue.add.mockRejectedValueOnce(new Error("redis down"));
    await expect(service.announce("news", "p1")).resolves.toBeUndefined();
  });

  it("announce does nothing when push is not configured", async () => {
    setVapid(false);
    await service.announce("event", "ev1");
    expect(queue.add).not.toHaveBeenCalled();
  });
});

describe("PublicPushProcessor", () => {
  const now = new Date("2026-12-14T10:00:00Z");
  const sub = (id: string, locale = "pt") => ({ id, endpoint: `${FCM}/${id}`, ...keys, locale, events: true });
  let subs: Array<ReturnType<typeof sub>>;
  let claimed: Set<string>;
  const subscriptions = {
    find: vi.fn(async ({ where, take }: { where: Record<string, unknown>; take: number }) => {
      const after = (where.id as { _value?: string } | undefined)?._value ?? "";
      return subs.filter((s) => s.id > after).sort((a, b) => a.id.localeCompare(b.id)).slice(0, take);
    }),
    update: vi.fn(),
    delete: vi.fn(),
  };
  const deliveries = { update: vi.fn() };
  const events = { findOneBy: vi.fn() };
  const posts = { findOneBy: vi.fn() };
  const associationPosts = { findOneBy: vi.fn() };
  const translations = { find: vi.fn(async () => []) };
  const dataSource = {
    query: vi.fn(async (_sql: string, params: string[]) => {
      const key = `${params[1]}:${params[2]}`;
      if (claimed.has(key)) return [];
      claimed.add(key);
      return [{ id: "d1" }];
    }),
  };
  const modules = { isEnabled: vi.fn(async () => true) };
  const sender = { send: vi.fn(async (): Promise<PushSendResult> => ({ ok: true })) };

  const processor = () =>
    new PublicPushProcessor(
      subscriptions as never,
      deliveries as never,
      events as never,
      posts as never,
      associationPosts as never,
      translations as never,
      dataSource as never,
      modules as never,
      sender as unknown as PushSender,
    );

  beforeEach(() => {
    vi.clearAllMocks();
    setVapid(true);
    subs = [sub("a"), sub("b", "en")];
    claimed = new Set();
    modules.isEnabled.mockImplementation(async () => true);
    sender.send.mockImplementation(async () => ({ ok: true }));
    events.findOneBy.mockResolvedValue({
      id: "ev1",
      title: "Gala",
      date: new Date("2026-12-19T20:00:00Z"),
      location: null,
      description: null,
      published: true,
    });
  });

  afterEach(() => setVapid(false));

  it("sends to every follower in their language and records the delivery", async () => {
    const summary = await processor().announce("event", "ev1", now);
    expect(summary).toEqual({ sent: 2, failed: 0, removed: 0 });
    const titles = sender.send.mock.calls.map((c) => (c as unknown as [unknown, { title: string }])[1].title);
    expect(titles.sort()).toEqual(["New event: Gala", "Novo evento: Gala"]);
    expect(subscriptions.find).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ events: true }) }));
    expect(deliveries.update).toHaveBeenCalledWith(
      { id: "d1" },
      expect.objectContaining({ sent: 2, failed: 0, removed: 0, finishedAt: expect.any(Date) }),
    );
  });

  it("announces an item only once, however many times it is saved", async () => {
    await processor().announce("event", "ev1", now);
    sender.send.mockClear();
    expect(await processor().announce("event", "ev1", now)).toBeNull();
    expect(sender.send).not.toHaveBeenCalled();
  });

  it("sends nothing for an unpublished item, a past event, or a module that is off", async () => {
    events.findOneBy.mockResolvedValueOnce(null);
    expect(await processor().announce("event", "ev1", now)).toBeNull();
    events.findOneBy.mockResolvedValueOnce({ id: "ev1", title: "Velho", date: new Date("2026-12-01T20:00:00Z"), published: true });
    expect(await processor().announce("event", "ev1", now)).toBeNull();
    modules.isEnabled.mockImplementation(async () => false);
    expect(await processor().announce("event", "ev1", now)).toBeNull();
    expect(sender.send).not.toHaveBeenCalled();
    // Nothing was claimed: publishing it later (or turning the module on) still announces it.
    expect(claimed.size).toBe(0);
  });

  it("skips an association night that is already over, keeps one without a date", async () => {
    associationPosts.findOneBy.mockResolvedValueOnce({ id: "a1", title: "Ontem", eventDate: new Date("2026-12-12T12:00:00Z") });
    expect(await processor().announce("association", "a1", now)).toBeNull();
    associationPosts.findOneBy.mockResolvedValueOnce({ id: "a2", title: "Ementa", eventDate: null, eventTimeLabel: null, description: null });
    subs = subs.map((s) => ({ ...s, association: true }));
    expect(await processor().announce("association", "a2", now)).toEqual({ sent: 2, failed: 0, removed: 0 });
  });

  it("removes gone subscriptions and counts temporary failures", async () => {
    sender.send
      .mockResolvedValueOnce({ ok: false, gone: true, statusCode: 410, message: "gone" })
      .mockResolvedValueOnce({ ok: false, gone: false, statusCode: 503, message: "busy" });
    expect(await processor().announce("event", "ev1", now)).toEqual({ sent: 0, failed: 1, removed: 1 });
    expect(subscriptions.delete).toHaveBeenCalledTimes(1);
  });

  it("goes through large lists in batches", async () => {
    subs = Array.from({ length: PUBLIC_PUSH_BATCH + 3 }, (_, i) => sub(`s${String(i).padStart(5, "0")}`));
    expect(await processor().announce("event", "ev1", now)).toEqual({ sent: PUBLIC_PUSH_BATCH + 3, failed: 0, removed: 0 });
    expect(subscriptions.find).toHaveBeenCalledTimes(2);
  });

  it("does nothing without VAPID keys", async () => {
    setVapid(false);
    expect(await processor().announce("event", "ev1", now)).toBeNull();
    expect(dataSource.query).not.toHaveBeenCalled();
  });
});

describe("public push DTOs", () => {
  async function errorsOf(Cls: new () => object, plain: Record<string, unknown>) {
    const { plainToInstance } = await import("class-transformer");
    const { validate } = await import("class-validator");
    return validate(plainToInstance(Cls, plain), { whitelist: true, forbidNonWhitelisted: true });
  }

  it("accepts a browser subscription with three topics and a site language", async () => {
    const { PublicPushSubscribeDto } = await import("./public-push.dto");
    expect(await errorsOf(PublicPushSubscribeDto, { subscription: { endpoint: FCM, keys }, topics: allTopics, locale: "es" })).toHaveLength(0);
  });

  it("rejects missing or non-boolean topics, bad keys, http endpoints and unknown languages", async () => {
    const { PublicPushSubscribeDto } = await import("./public-push.dto");
    const ok = { subscription: { endpoint: FCM, keys }, topics: allTopics, locale: "pt" };
    for (const bad of [
      { ...ok, topics: { events: true } },
      { ...ok, topics: { ...allTopics, news: "yes" } },
      { ...ok, subscription: { endpoint: "http://fcm.googleapis.com/x", keys } },
      { ...ok, subscription: { endpoint: FCM, keys: { p256dh: "not base64!", auth: "x" } } },
      { ...ok, locale: "de" },
      { ...ok, extra: 1 },
    ]) {
      expect(await errorsOf(PublicPushSubscribeDto, bad)).not.toHaveLength(0);
    }
  });
});
