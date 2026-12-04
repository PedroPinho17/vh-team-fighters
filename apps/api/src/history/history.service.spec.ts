import { beforeEach, describe, expect, it, vi } from "vitest";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { PageContent, SiteSettings } from "@vh/database";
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
    create: vi.fn((x) => x),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  const txManager = {
    getRepository: vi.fn((entity: unknown) =>
      entity === PageContent ? pages : entity === SiteSettings ? settings : undefined,
    ),
  };
  const dataSource = {
    transaction: vi.fn(async (cb: (m: unknown) => unknown) => cb(txManager)),
  };
  const translations = { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() };
  let service: HistoryService;

  beforeEach(() => {
    vi.clearAllMocks();
    redis.getJson.mockReset();
    redis.setJson.mockReset();
    redis.del.mockReset();
    dataSource.transaction.mockImplementation(async (cb: (m: unknown) => unknown) => cb(txManager));
    service = new HistoryService(
      milestones as never,
      pages as never,
      settings as never,
      redis as never,
      dataSource as never,
      translations as never,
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

  it("getPublic falls back to the database when Redis getJson rejects", async () => {
    redis.getJson.mockRejectedValue(new Error("redis down"));
    redis.setJson.mockRejectedValue(new Error("redis down"));
    pages.findOneBy.mockResolvedValue({ key: "historia", title: "História" });
    settings.find.mockResolvedValue([{ historyFoundedYear: 2012, historyFounderName: "X" }]);
    milestones.find.mockResolvedValue([]);

    const payload = await service.getPublic();
    expect(payload.foundedYear).toBe(2012);
    expect(pages.findOneBy).toHaveBeenCalledWith({ key: "historia" });
  });

  it("updateMeta saves page and settings in one transaction and invalidates Redis cache", async () => {
    pages.findOneBy.mockResolvedValue({ key: "historia", title: "História" });
    pages.save.mockImplementation(async (x) => x);
    settings.find.mockResolvedValue([{ historyFoundedYear: null }]);
    settings.save.mockImplementation(async (x) => x);
    milestones.find.mockResolvedValue([]);

    await service.updateMeta({ title: "A nossa história", foundedYear: 2008 });
    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(settings.save).toHaveBeenCalledWith(expect.objectContaining({ historyFoundedYear: 2008 }));
    expect(redis.del).toHaveBeenCalledWith(PUBLIC_HISTORY_CACHE_KEY);
  });

  it("updateMeta creates SiteSettings when none exists", async () => {
    pages.findOneBy.mockResolvedValue(null);
    pages.save.mockImplementation(async (x) => x);
    settings.find.mockResolvedValue([]);
    settings.save.mockImplementation(async (x) => x);
    milestones.find.mockResolvedValue([]);

    await service.updateMeta({ foundedYear: 2001, founderName: "Mestre" });
    expect(settings.create).toHaveBeenCalledWith(
      expect.objectContaining({
        clubName: "VH Team Fighters",
        historyFoundedYear: 2001,
        historyFounderName: "Mestre",
      }),
    );
    expect(settings.save).toHaveBeenCalledWith(
      expect.objectContaining({ clubName: "VH Team Fighters", historyFoundedYear: 2001 }),
    );
  });

  it("updateMeta creates SiteSettings with null history fields when the dto omits them", async () => {
    pages.findOneBy.mockResolvedValue({ key: "historia", title: "História" });
    pages.save.mockImplementation(async (x) => x);
    settings.find.mockResolvedValue([]);
    settings.save.mockImplementation(async (x) => x);
    milestones.find.mockResolvedValue([]);

    await service.updateMeta({ intro: "Olá" });
    expect(settings.save).toHaveBeenCalledWith(
      expect.objectContaining({
        clubName: "VH Team Fighters",
        historyFoundedYear: null,
        historyFounderName: null,
      }),
    );
  });

  it("updateMeta does not invalidate the cache when the transaction fails", async () => {
    dataSource.transaction.mockRejectedValueOnce(new Error("tx failed"));
    await expect(service.updateMeta({ title: "X" })).rejects.toThrow("tx failed");
    expect(redis.del).not.toHaveBeenCalled();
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

    expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith("history_milestone", "m2");

    redis.del.mockClear();
    await service.removeMilestone("m2");
    expect(redis.del).toHaveBeenCalledWith(PUBLIC_HISTORY_CACHE_KEY);
    expect(translations.deleteForEntity).toHaveBeenCalledWith("history_milestone", "m2");
  });

  it("updateMeta queues a refresh of the history page translations", async () => {
    pages.findOneBy.mockResolvedValue({ key: "historia", title: "História" });
    pages.save.mockImplementation(async (x) => x);
    settings.find.mockResolvedValue([{ historyFoundedYear: null }]);
    settings.save.mockImplementation(async (x) => x);
    milestones.find.mockResolvedValue([]);
    await service.updateMeta({ title: "A nossa história" });
    expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith("history_page", "historia");
  });

  it("removeMilestone keeps the translations when the milestone cannot be removed", async () => {
    milestones.findOneBy.mockResolvedValue({ id: "m9" });
    milestones.remove.mockRejectedValue(new Error("db down"));
    await expect(service.removeMilestone("m9")).rejects.toThrow("db down");
    expect(translations.deleteForEntity).not.toHaveBeenCalled();
  });

  it("save succeeds when Redis del fails", async () => {
    redis.del.mockRejectedValue(new Error("redis down"));
    milestones.createQueryBuilder.mockReturnValue({
      select: () => ({
        getRawOne: async () => ({ max: "0" }),
      }),
    });
    milestones.save.mockImplementation(async (x) => ({ id: "m3", ...x }));

    await expect(
      service.createMilestone({ year: 2016, title: "T", body: "B" }),
    ).resolves.toMatchObject({ id: "m3", sortOrder: 1 });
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

  it("reorder rejects duplicate ids with BadRequest", async () => {
    await expect(
      service.reorder({
        items: [
          { id: "a", sortOrder: 0 },
          { id: "a", sortOrder: 1 },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(milestones.findBy).not.toHaveBeenCalled();
    expect(milestones.save).not.toHaveBeenCalled();
  });

  it("reorder rejects unknown ids with NotFound", async () => {
    milestones.findBy.mockResolvedValue([{ id: "a", sortOrder: 0 }]);
    await expect(
      service.reorder({
        items: [
          { id: "a", sortOrder: 1 },
          { id: "ghost", sortOrder: 0 },
        ],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(milestones.save).not.toHaveBeenCalled();
  });

  it("updateMilestone throws when missing", async () => {
    milestones.findOneBy.mockResolvedValue(null);
    await expect(
      service.updateMilestone("missing", { year: 2020, title: "X", body: "Y" }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
