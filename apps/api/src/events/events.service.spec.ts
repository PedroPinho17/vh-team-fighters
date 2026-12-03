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
  let service: EventsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new EventsService(events as never, redis as never);
  });

  it("getPublic throws when missing", async () => {
    events.findOneBy.mockResolvedValue(null);
    await expect(service.getPublic("x")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("create invalidates cache", async () => {
    events.save.mockResolvedValue({ id: "ev1" });
    await service.create({ title: "T", date: new Date().toISOString() } as never);
    expect(redis.del).toHaveBeenCalledWith("public:events");
  });

  it("listPublic filters published", async () => {
    redis.getJson.mockResolvedValue(null);
    events.find.mockResolvedValue([]);
    await service.listPublic();
    expect(events.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { published: true } }),
    );
  });

  it("remove invalidates cache", async () => {
    events.findOneBy.mockResolvedValue({ id: "ev1" });
    events.remove.mockResolvedValue({});
    await service.remove("ev1");
    expect(redis.del).toHaveBeenCalledWith("public:events");
  });
});
