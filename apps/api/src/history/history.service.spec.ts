import { beforeEach, describe, expect, it, vi } from "vitest";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { PageContent, PersonRole, SiteSettings } from "@vh/database";
import { HistoryService } from "./history.service";
import { HISTORY_FOUNDER_NOT_COACH } from "./history-founder";
import {
  PUBLIC_HISTORY_CACHE_KEY,
  PUBLIC_SITE_CONTENT_CACHE_KEY,
} from "../common/cache-keys";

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
  const people = { findOneBy: vi.fn() };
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

  const publishedCoach = {
    id: "coach-1",
    name: "Vítor Hugo",
    photoKey: "people/vh.jpg",
    role: PersonRole.COACH,
    published: true,
    publicationConsent: true,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    redis.getJson.mockReset();
    redis.setJson.mockReset();
    redis.del.mockReset();
    people.findOneBy.mockResolvedValue(null);
    dataSource.transaction.mockImplementation(async (cb: (m: unknown) => unknown) => cb(txManager));
    service = new HistoryService(
      milestones as never,
      pages as never,
      settings as never,
      people as never,
      redis as never,
      dataSource as never,
      translations as never,
    );
  });

  it("getPublic caches founder resolved by id under public:history", async () => {
    redis.getJson.mockResolvedValue(null);
    pages.findOneBy.mockResolvedValue({ key: "historia", title: "História" });
    settings.find.mockResolvedValue([
      {
        historyFoundedYear: 2010,
        historyFounderName: "Exemplo",
        historyFounderPersonId: "coach-1",
      },
    ]);
    people.findOneBy.mockResolvedValue(publishedCoach);
    milestones.find.mockResolvedValue([{ id: "m1", year: 2010, title: "Início" }]);

    const payload = await service.getPublic();
    expect(payload.founder).toEqual({
      id: "coach-1",
      name: "Vítor Hugo",
      photoKey: "people/vh.jpg",
    });
    expect(payload.founderName).toBe("Vítor Hugo");
    expect(redis.setJson).toHaveBeenCalledWith(
      PUBLIC_HISTORY_CACHE_KEY,
      expect.objectContaining({ founderName: "Vítor Hugo" }),
      120,
    );
  });

  it("getPublic falls back to legacy name when the coach is unpublished", async () => {
    redis.getJson.mockResolvedValue(null);
    pages.findOneBy.mockResolvedValue({ key: "historia", title: "História" });
    settings.find.mockResolvedValue([
      {
        historyFoundedYear: 2012,
        historyFounderName: "Nome legado",
        historyFounderPersonId: "coach-1",
      },
    ]);
    people.findOneBy.mockResolvedValue({ ...publishedCoach, published: false });
    milestones.find.mockResolvedValue([]);

    const payload = await service.getPublic();
    expect(payload.founder).toBeNull();
    expect(payload.founderName).toBe("Nome legado");
  });

  it("updateMeta saves founderPersonId, validates COACH and invalidates history + site-content", async () => {
    pages.findOneBy.mockResolvedValue({ key: "historia", title: "História" });
    pages.save.mockImplementation(async (x) => x);
    settings.find.mockResolvedValue([{ historyFoundedYear: null }]);
    settings.save.mockImplementation(async (x) => x);
    milestones.find.mockResolvedValue([]);
    people.findOneBy.mockResolvedValue(publishedCoach);

    await service.updateMeta({ title: "A nossa história", foundedYear: 2008, founderPersonId: "coach-1" });
    expect(settings.save).toHaveBeenCalledWith(
      expect.objectContaining({ historyFounderPersonId: "coach-1", historyFoundedYear: 2008 }),
    );
    expect(redis.del).toHaveBeenCalledWith(
      PUBLIC_HISTORY_CACHE_KEY,
      PUBLIC_SITE_CONTENT_CACHE_KEY,
    );
  });

  it("updateMeta rejects non-coach and unknown ids", async () => {
    people.findOneBy.mockResolvedValueOnce({ ...publishedCoach, role: PersonRole.FIGHTER });
    await expect(service.updateMeta({ founderPersonId: "f1" })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.updateMeta({ founderPersonId: "f1" })).rejects.toThrow(
      HISTORY_FOUNDER_NOT_COACH,
    );

    people.findOneBy.mockResolvedValue(null);
    await expect(service.updateMeta({ founderPersonId: "missing" })).rejects.toThrow(
      HISTORY_FOUNDER_NOT_COACH,
    );
  });

  it("updateMeta creates SiteSettings when none exists", async () => {
    pages.findOneBy.mockResolvedValue(null);
    pages.save.mockImplementation(async (x) => x);
    settings.find.mockResolvedValue([]);
    settings.save.mockImplementation(async (x) => x);
    milestones.find.mockResolvedValue([]);
    people.findOneBy.mockResolvedValue(publishedCoach);

    await service.updateMeta({ foundedYear: 2001, founderPersonId: "coach-1" });
    expect(settings.create).toHaveBeenCalledWith(
      expect.objectContaining({
        clubName: "VH Team Fighters",
        historyFoundedYear: 2001,
        historyFounderPersonId: "coach-1",
      }),
    );
  });

  it("updateMeta clears founder with null and does not invalidate when the transaction fails", async () => {
    pages.findOneBy.mockResolvedValue({ key: "historia", title: "História" });
    pages.save.mockImplementation(async (x) => x);
    settings.find.mockResolvedValue([{ historyFounderPersonId: "coach-1" }]);
    settings.save.mockImplementation(async (x) => x);
    milestones.find.mockResolvedValue([]);

    await service.updateMeta({ founderPersonId: null });
    expect(settings.save).toHaveBeenCalledWith(
      expect.objectContaining({ historyFounderPersonId: null }),
    );

    dataSource.transaction.mockRejectedValueOnce(new Error("tx failed"));
    await expect(service.updateMeta({ title: "X" })).rejects.toThrow("tx failed");
  });

  it("createMilestone and removeMilestone invalidate cache", async () => {
    milestones.createQueryBuilder.mockReturnValue({
      select: () => ({
        getRawOne: async () => ({ max: "2" }),
      }),
    });
    milestones.save.mockResolvedValue({ id: "m1" });
    milestones.findOneBy.mockResolvedValue({ id: "m1" });
    milestones.remove.mockResolvedValue(undefined);

    await service.createMilestone({ year: 2011, title: "T", body: "B" } as never);
    expect(redis.del).toHaveBeenCalledWith(
      PUBLIC_HISTORY_CACHE_KEY,
      PUBLIC_SITE_CONTENT_CACHE_KEY,
    );

    await service.removeMilestone("m1");
    expect(translations.deleteForEntity).toHaveBeenCalledWith("history_milestone", "m1");
  });

  it("reorder throws on duplicate or missing ids", async () => {
    await expect(
      service.reorder({ items: [{ id: "a", sortOrder: 0 }, { id: "a", sortOrder: 1 }] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    milestones.findBy.mockResolvedValue([{ id: "a" }]);
    await expect(
      service.reorder({ items: [{ id: "a", sortOrder: 0 }, { id: "b", sortOrder: 1 }] }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
