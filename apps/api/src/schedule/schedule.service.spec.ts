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
  let service: ScheduleService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ScheduleService(slots as never, redis as never);
  });

  it("listPublic caches on miss", async () => {
    redis.getJson.mockResolvedValue(null);
    slots.find.mockResolvedValue([]);
    await service.listPublic();
    expect(redis.setJson).toHaveBeenCalled();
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

  it("update invalidates cache", async () => {
    slots.findOneBy.mockResolvedValue({ id: "s1" });
    slots.save.mockResolvedValue({ id: "s1" });
    await service.update("s1", { day: "TUESDAY" } as never);
    expect(redis.del).toHaveBeenCalledWith("public:schedule");
  });

  it("listAdmin reads repository", async () => {
    slots.find.mockResolvedValue([]);
    await service.listAdmin();
    expect(slots.find).toHaveBeenCalled();
  });
});
