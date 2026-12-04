import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundException } from "@nestjs/common";
import { HistoryService } from "./history.service";
import { PUBLIC_HISTORY_CACHE_KEY } from "../common/cache-keys";

describe("HistoryService", () => {
  const milestones = {
    find: vi.fn(),
    findBy: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const pages = {
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
  };
  const settings = {
    find: vi.fn(),
    save: vi.fn(),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  let service: HistoryService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new HistoryService(
      milestones as never,
      pages as never,
      settings as never,
      redis as never,
    );
  });

  it("getPublic caches the payload under public:history", async () => {
    redis.getJson.mockResolvedValue(null);
    pages.findOneBy.mockResolvedValue({ key: "historia", title: "História" });
    settings.find.mockResolvedValue([{ historyFoundedYear: 2010, historyFounderName: "Exemplo" }]);
    milestones.find.mockResolvedValue([{ id: "m1", year: 2010, title: "Início" }]);

    const payload = await service.getPublic();
    expect(payload.foundedYear).toBe(2010);
    expect(redis.setJson).toHaveBeenCalledWith(
      PUBLIC_HISTORY_CACHE_KEY,
      expect.objectContaining({ founderName: "Exemplo" }),
      120,
    );
  });

  it("updateMeta invalidates Redis cache", async () => {
    pages.findOneBy.mockResolvedValue({ key: "historia", title: "História" });
    pages.save.mockImplementation(async (x) => x);
    settings.find.mockResolvedValue([{ historyFoundedYear: null }]);
    settings.save.mockImplementation(async (x) => x);
    milestones.find.mockResolvedValue([]);

    await service.updateMeta({ title: "A nossa história", foundedYear: 2008 });
    expect(redis.del).toHaveBeenCalledWith(PUBLIC_HISTORY_CACHE_KEY);
  });

  it("createMilestone and removeMilestone invalidate cache", async () => {
    milestones.createQueryBuilder.mockReturnValue({
      select: () => ({
        getRawOne: async () => ({ max: "0" }),
      }),
    });
    milestones.save.mockImplementation(async (x) => ({ id: "m2", ...x }));
    milestones.findOneBy.mockResolvedValue({ id: "m2" });
    milestones.remove.mockResolvedValue(undefined);

    await service.createMilestone({ year: 2015, title: "T", body: "B" });
    expect(redis.del).toHaveBeenCalledWith(PUBLIC_HISTORY_CACHE_KEY);

    redis.del.mockClear();
    await service.removeMilestone("m2");
    expect(redis.del).toHaveBeenCalledWith(PUBLIC_HISTORY_CACHE_KEY);
  });

  it("reorder updates sortOrder and invalidates cache", async () => {
    milestones.findBy.mockResolvedValue([
      { id: "a", sortOrder: 0 },
      { id: "b", sortOrder: 1 },
    ]);
    milestones.save.mockImplementation(async (rows) => rows);
    milestones.find.mockResolvedValue([]);

    await service.reorder({
      items: [
        { id: "a", sortOrder: 1 },
        { id: "b", sortOrder: 0 },
      ],
    });
    expect(redis.del).toHaveBeenCalledWith(PUBLIC_HISTORY_CACHE_KEY);
  });

  it("updateMilestone throws when missing", async () => {
    milestones.findOneBy.mockResolvedValue(null);
    await expect(
      service.updateMilestone("missing", { year: 2020, title: "X", body: "Y" }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
