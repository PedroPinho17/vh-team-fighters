import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundException } from "@nestjs/common";
import { ScheduleService } from "./schedule.service";

describe("ScheduleService", () => {
  const slots = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  const modalities = { findOneBy: vi.fn(), createQueryBuilder: vi.fn() };
  let service: ScheduleService;

  beforeEach(() => {
    vi.clearAllMocks();
    modalities.findOneBy.mockResolvedValue(null);
    service = new ScheduleService(slots as never, redis as never, modalities as never);
  });

  it("listPublic caches on miss", async () => {
    redis.getJson.mockResolvedValue(null);
    slots.find.mockResolvedValue([]);
    await expect(service.listPublic()).resolves.toEqual([]);
    expect(slots.find).toHaveBeenCalledWith({
      where: { published: true },
      order: { sortOrder: "ASC", startTime: "ASC" },
    });
    expect(redis.setJson).toHaveBeenCalledWith("public:schedule", [], 120);
  });

  it("listPublic returns cache hit without querying", async () => {
    redis.getJson.mockResolvedValue([{ id: "s1" }]);
    await expect(service.listPublic()).resolves.toEqual([{ id: "s1" }]);
    expect(slots.find).not.toHaveBeenCalled();
  });

  it("get throws when missing", async () => {
    slots.findOneBy.mockResolvedValue(null);
    await expect(service.get("x")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("create invalidates cache", async () => {
    slots.save.mockResolvedValue({ id: "s1" });
    await service.create({ day: "MONDAY" } as never);
    expect(redis.del).toHaveBeenCalledWith("public:schedule");
  });

  it("update invalidates cache and keeps omitted fields", async () => {
    slots.findOneBy.mockResolvedValue({ id: "s1", day: "MONDAY", level: "Todos", note: "Trazer luvas" });
    slots.save.mockImplementation(async (entity) => entity);
    const result = await service.update("s1", {
      day: "TUESDAY",
      level: undefined,
      note: undefined,
    } as never);
    expect(result).toEqual({ id: "s1", day: "TUESDAY", level: "Todos", note: "Trazer luvas" });
    expect(redis.del).toHaveBeenCalledWith("public:schedule");
  });

  it("remove invalidates cache", async () => {
    slots.findOneBy.mockResolvedValue({ id: "s1" });
    slots.remove.mockResolvedValue({});
    await expect(service.remove("s1")).resolves.toEqual({ ok: true });
    expect(redis.del).toHaveBeenCalledWith("public:schedule");
  });

  it("listAdmin orders by sortOrder then day", async () => {
    slots.find.mockResolvedValue([]);
    await service.listAdmin();
    expect(slots.find).toHaveBeenCalledWith({ order: { sortOrder: "ASC", day: "ASC" } });
  });
});
