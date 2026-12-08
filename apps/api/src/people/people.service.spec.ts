import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundException } from "@nestjs/common";
import { PeopleService } from "./people.service";

const ALL_PEOPLE_KEYS = ["public:people:all", "public:people:FIGHTER", "public:people:COACH"];

describe("PeopleService", () => {
  const people = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  const translations = { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() };
  let service: PeopleService;

  beforeEach(() => {
    vi.clearAllMocks();
    people.createQueryBuilder.mockReturnValue({
      select: vi.fn().mockReturnValue({ getRawOne: vi.fn().mockResolvedValue({ max: null }) }),
    });
    service = new PeopleService(people as never, redis as never, translations as never);
  });

  it("listPublic returns cached data on hit", async () => {
    const cached = [{ id: "p1", name: "Ana" }];
    redis.getJson.mockResolvedValue(cached);
    await expect(service.listPublic()).resolves.toEqual(cached);
    expect(people.find).not.toHaveBeenCalled();
  });

  it("listPublic loads from repository and caches on miss", async () => {
    redis.getJson.mockResolvedValue(null);
    const rows = [{ id: "p1" }];
    people.find.mockResolvedValue(rows);
    await expect(service.listPublic()).resolves.toEqual(rows);
    expect(people.find).toHaveBeenCalledWith({
      where: { published: true },
      order: { sortOrder: "ASC", name: "ASC" },
    });
    expect(redis.setJson).toHaveBeenCalledWith("public:people:all", rows, 120);
  });

  it("listPublic by role uses the role cache key", async () => {
    redis.getJson.mockResolvedValue(null);
    people.find.mockResolvedValue([]);
    await service.listPublic("COACH" as never);
    expect(people.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { published: true, role: "COACH" } }),
    );
    expect(redis.setJson).toHaveBeenCalledWith("public:people:COACH", [], 120);
  });

  it("get throws NotFoundException when missing", async () => {
    people.findOneBy.mockResolvedValue(null);
    await expect(service.get("missing")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("create invalidates public caches", async () => {
    people.save.mockResolvedValue({ id: "p1" });
    await service.create({ name: "Ana" } as never);
    expect(redis.del).toHaveBeenCalledWith(...ALL_PEOPLE_KEYS);
  });

  it("update preserves omitted optional fields in the PUT response", async () => {
    people.findOneBy.mockResolvedValue({
      id: "p1",
      role: "FIGHTER",
      name: "Ana",
      bio: "Bio",
      photoKey: "people/ana.jpg",
      weightKg: 61.5,
      titles: ["Campeã"],
      sortOrder: 2,
      published: true,
    });
    people.save.mockImplementation(async (entity) => entity);
    const result = await service.update("p1", {
      role: "FIGHTER",
      name: "Ana Silva",
      bio: "Bio",
      photoKey: undefined,
      weightKg: undefined,
      titles: undefined,
      sortOrder: undefined,
      published: undefined,
    } as never);
    expect(result).toEqual({
      id: "p1",
      role: "FIGHTER",
      name: "Ana Silva",
      bio: "Bio",
      photoKey: "people/ana.jpg",
      weightKg: 61.5,
      titles: ["Campeã"],
      sortOrder: 2,
      published: true,
    });
    expect(redis.del).toHaveBeenCalledWith(...ALL_PEOPLE_KEYS);
  });

  it("update still applies explicit null (clears a field)", async () => {
    people.findOneBy.mockResolvedValue({ id: "p1", photoKey: "people/ana.jpg" });
    people.save.mockImplementation(async (entity) => entity);
    const result = await service.update("p1", { photoKey: null } as never);
    expect(result).toEqual({ id: "p1", photoKey: null });
  });

  it("remove throws NotFound and does not invalidate for unknown id", async () => {
    people.findOneBy.mockResolvedValue(null);
    await expect(service.remove("missing")).rejects.toBeInstanceOf(NotFoundException);
    expect(redis.del).not.toHaveBeenCalled();
    expect(translations.deleteForEntity).not.toHaveBeenCalled();
  });

  it("remove drops the person's translations after deleting it", async () => {
    people.findOneBy.mockResolvedValue({ id: "p1" });
    people.remove.mockResolvedValue({});
    await service.remove("p1");
    expect(translations.deleteForEntity).toHaveBeenCalledWith("person", "p1");
    expect(redis.del).toHaveBeenCalledWith(...ALL_PEOPLE_KEYS);
  });

  it("update queues a refresh of the stale DeepL translations", async () => {
    people.findOneBy.mockResolvedValue({ id: "p1", bio: "Bio" });
    people.save.mockImplementation(async (entity) => entity);
    await service.update("p1", { bio: "Nova bio" } as never);
    expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith("person", "p1");
  });

  it("listAdmin orders by role then sortOrder", async () => {
    people.find.mockResolvedValue([]);
    await service.listAdmin();
    expect(people.find).toHaveBeenCalledWith({ order: { role: "ASC", sortOrder: "ASC" } });
  });
});
