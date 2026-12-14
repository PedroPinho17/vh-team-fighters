import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundException } from "@nestjs/common";
import { EventsService } from "./events.service";

describe("EventsService", () => {
  const events = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  const translations = { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() };
  const publicPush = { announce: vi.fn() };
  let service: EventsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new EventsService(events as never, redis as never, translations as never, publicPush as never);
  });

  it("listPublic uses cache", async () => {
    redis.getJson.mockResolvedValue([{ id: "ev1" }]);
    await expect(service.listPublic()).resolves.toEqual([{ id: "ev1" }]);
    expect(events.find).not.toHaveBeenCalled();
  });

  it("listPublic cache miss returns published events ordered by date and caches", async () => {
    redis.getJson.mockResolvedValue(null);
    const rows = [{ id: "ev1" }];
    events.find.mockResolvedValue(rows);
    await expect(service.listPublic()).resolves.toEqual(rows);
    expect(events.find).toHaveBeenCalledWith({
      where: { published: true },
      order: { date: "ASC" },
    });
    expect(redis.setJson).toHaveBeenCalledWith("public:events", rows, 120);
  });

  it("listPublic upcoming keeps today and later (Lisbon), soonest first, and applies the limit", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-11T12:00:00Z"));
    try {
      redis.getJson.mockResolvedValue([
        { id: "past", date: "2026-12-10T18:00:00.000Z" },
        { id: "today", date: "2026-12-11T19:00:00.000Z" },
        { id: "next", date: "2026-12-15T10:00:00.000Z" },
        { id: "later", date: "2027-01-20T10:00:00.000Z" },
      ]);
      const all = (await service.listPublic({ upcoming: true })) as Array<{ id: string }>;
      expect(all.map((e) => e.id)).toEqual(["today", "next", "later"]);
      const two = (await service.listPublic({ upcoming: true, limit: 2 })) as Array<{ id: string }>;
      expect(two.map((e) => e.id)).toEqual(["today", "next"]);
      const first = (await service.listPublic({ limit: 1 })) as Array<{ id: string }>;
      expect(first.map((e) => e.id)).toEqual(["past"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("getPublic throws when not found", async () => {
    events.findOneBy.mockResolvedValue(null);
    await expect(service.getPublic("x")).rejects.toBeInstanceOf(NotFoundException);
    expect(events.findOneBy).toHaveBeenCalledWith({ id: "x", published: true });
  });

  it("create invalidates cache", async () => {
    events.save.mockResolvedValue({ id: "ev1" });
    await service.create({ title: "Fight", date: "2026-01-01", published: true } as never);
    expect(events.create).toHaveBeenCalledWith(
      expect.objectContaining({ date: new Date("2026-01-01") }),
    );
    expect(redis.del).toHaveBeenCalledWith("public:events");
  });

  it("announces a published event to the public subscribers, never a draft", async () => {
    events.save.mockResolvedValueOnce({ id: "ev1", published: true });
    await service.create({ title: "Gala", date: "2026-01-01", published: true } as never);
    expect(publicPush.announce).toHaveBeenCalledWith("event", "ev1");

    publicPush.announce.mockClear();
    events.save.mockResolvedValueOnce({ id: "ev2", published: false });
    await service.create({ title: "Rascunho", date: "2026-01-01", published: false } as never);
    expect(publicPush.announce).not.toHaveBeenCalled();
  });

  it("announces when an update leaves the event published (the worker sends it once ever)", async () => {
    events.findOneBy.mockResolvedValue({ id: "ev1", title: "Gala", published: false });
    events.save.mockImplementation(async (entity) => entity);
    await service.update("ev1", { title: "Gala", date: "2026-02-01", published: true } as never);
    expect(publicPush.announce).toHaveBeenCalledWith("event", "ev1");
  });

  it("update keeps omitted fields and converts date", async () => {
    events.findOneBy.mockResolvedValue({
      id: "ev1",
      title: "Gala",
      date: new Date("2026-01-01T00:00:00Z"),
      location: "Lobão",
      imageKey: "events/gala.jpg",
    });
    events.save.mockImplementation(async (entity) => entity);
    const result = await service.update("ev1", {
      title: "Gala VH",
      date: "2026-02-01T20:00:00.000Z",
      location: undefined,
      imageKey: undefined,
    } as never);
    expect(result).toEqual({
      id: "ev1",
      title: "Gala VH",
      date: new Date("2026-02-01T20:00:00.000Z"),
      location: "Lobão",
      imageKey: "events/gala.jpg",
    });
    expect(redis.del).toHaveBeenCalledWith("public:events");
  });

  it("listAdmin orders by date desc", async () => {
    events.find.mockResolvedValue([]);
    await service.listAdmin();
    expect(events.find).toHaveBeenCalledWith({ order: { date: "DESC" } });
  });

  it("getAdmin returns the event even when unpublished", async () => {
    const row = { id: "ev1", published: false };
    events.findOneBy.mockResolvedValue(row);
    await expect(service.getAdmin("ev1")).resolves.toBe(row);
    expect(events.findOneBy).toHaveBeenCalledWith({ id: "ev1" });
  });

  it("getAdmin throws NotFoundException when missing", async () => {
    events.findOneBy.mockResolvedValue(null);
    await expect(service.getAdmin("x")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("remove deletes and invalidates", async () => {
    events.findOneBy.mockResolvedValue({ id: "ev1" });
    events.remove.mockResolvedValue({});
    await service.remove("ev1");
    expect(redis.del).toHaveBeenCalledWith("public:events");
    expect(translations.deleteForEntity).toHaveBeenCalledWith("event", "ev1");
  });

  it("remove keeps the translations when the delete itself fails", async () => {
    events.findOneBy.mockResolvedValue({ id: "ev1" });
    events.remove.mockRejectedValue(new Error("db down"));
    await expect(service.remove("ev1")).rejects.toThrow("db down");
    expect(translations.deleteForEntity).not.toHaveBeenCalled();
  });

  it("update queues a refresh of the stale DeepL translations", async () => {
    events.findOneBy.mockResolvedValue({ id: "ev1", title: "Gala" });
    events.save.mockImplementation(async (entity) => entity);
    await service.update("ev1", { title: "Gala 2", date: "2026-02-01T20:00:00.000Z" } as never);
    expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith("event", "ev1");
  });
});
