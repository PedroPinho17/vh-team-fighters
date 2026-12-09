import { beforeEach, describe, expect, it, vi } from "vitest";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { homeFeaturedLimitMessage } from "@vh/shared";
import {
  PERSON_CONSENT_REQUIRED,
  PeopleService,
} from "./people.service";
import { PUBLIC_PERSON_SELECT, PUBLIC_PERSON_WHERE } from "./people.public";

const ALL_PEOPLE_KEYS = ["public:people:all", "public:people:FIGHTER", "public:people:COACH"];

describe("PeopleService", () => {
  const people = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
    count: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  const translations = { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() };
  let service: PeopleService;

  beforeEach(() => {
    vi.clearAllMocks();
    people.count.mockResolvedValue(0);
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

  it("listPublic loads published+consent rows and caches on miss", async () => {
    redis.getJson.mockResolvedValue(null);
    const rows = [{ id: "p1" }];
    people.find.mockResolvedValue(rows);
    await expect(service.listPublic()).resolves.toEqual(rows);
    expect(people.find).toHaveBeenCalledWith({
      select: PUBLIC_PERSON_SELECT,
      where: { ...PUBLIC_PERSON_WHERE },
      order: { sortOrder: "ASC", name: "ASC" },
    });
    expect(redis.setJson).toHaveBeenCalledWith("public:people:all", rows, 120);
  });

  it("listPublic by role uses the role cache key and PUBLIC_PERSON_WHERE", async () => {
    redis.getJson.mockResolvedValue(null);
    people.find.mockResolvedValue([]);
    await service.listPublic("COACH" as never);
    expect(people.find).toHaveBeenCalledWith(
      expect.objectContaining({
        select: PUBLIC_PERSON_SELECT,
        where: { ...PUBLIC_PERSON_WHERE, role: "COACH" },
      }),
    );
    expect(redis.setJson).toHaveBeenCalledWith("public:people:COACH", [], 120);
  });

  it("get throws NotFoundException when missing", async () => {
    people.findOneBy.mockResolvedValue(null);
    await expect(service.get("missing")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("create requires publication consent when publishing", async () => {
    await expect(
      service.create({ name: "Ana", published: true, publicationConsent: false } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(people.save).not.toHaveBeenCalled();
  });

  it("create with consent invalidates public caches", async () => {
    people.save.mockResolvedValue({ id: "p1" });
    await service.create({
      name: "Ana",
      role: "COACH",
      bio: "Bio",
      published: true,
      publicationConsent: true,
    } as never);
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
      publicationConsent: true,
      featuredOnHome: false,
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
      publicationConsent: undefined,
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
      publicationConsent: true,
      featuredOnHome: false,
    });
    expect(redis.del).toHaveBeenCalledWith(...ALL_PEOPLE_KEYS);
  });

  it("update still applies explicit null (clears a field)", async () => {
    people.findOneBy.mockResolvedValue({
      id: "p1",
      photoKey: "people/ana.jpg",
      published: false,
      publicationConsent: false,
    });
    people.save.mockImplementation(async (entity) => entity);
    const result = await service.update("p1", { photoKey: null } as never);
    expect(result).toMatchObject({ id: "p1", photoKey: null });
  });

  it("update refuses to publish without consent", async () => {
    people.findOneBy.mockResolvedValue({
      id: "p1",
      published: false,
      publicationConsent: false,
      featuredOnHome: false,
      role: "COACH",
    });
    await expect(
      service.update("p1", { published: true, publicationConsent: false } as never),
    ).rejects.toThrow(PERSON_CONSENT_REQUIRED);
    expect(people.save).not.toHaveBeenCalled();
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
    people.findOneBy.mockResolvedValue({
      id: "p1",
      bio: "Bio",
      published: true,
      publicationConsent: true,
      featuredOnHome: false,
      role: "COACH",
    });
    people.save.mockImplementation(async (entity) => entity);
    await service.update("p1", { bio: "Nova bio" } as never);
    expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith("person", "p1");
  });

  it("listAdmin orders by role then sortOrder", async () => {
    people.find.mockResolvedValue([]);
    await service.listAdmin();
    expect(people.find).toHaveBeenCalledWith({ order: { role: "ASC", sortOrder: "ASC" } });
  });

  describe("«Mostrar na página inicial» (max 3 per role)", () => {
    it("create featuring a 4th coach → 409 and nothing is saved", async () => {
      people.count.mockResolvedValue(3);
      const err = await service
        .create({
          role: "COACH",
          name: "Ana",
          bio: "Bio",
          published: true,
          publicationConsent: true,
          featuredOnHome: true,
        } as never)
        .catch((e) => e);
      expect(err).toBeInstanceOf(ConflictException);
      expect(err.message).toBe(homeFeaturedLimitMessage("COACH"));
      expect(people.count).toHaveBeenCalledWith({
        where: { role: "COACH", featuredOnHome: true },
      });
      expect(people.save).not.toHaveBeenCalled();
    });

    it("fighters and coaches are counted apart", async () => {
      people.count.mockResolvedValue(0);
      people.save.mockImplementation(async (x) => x);
      await service.create({
        role: "FIGHTER",
        name: "Eva",
        bio: "Bio",
        published: true,
        publicationConsent: true,
        featuredOnHome: true,
      } as never);
      expect(people.count).toHaveBeenCalledWith({
        where: { role: "FIGHTER", featuredOnHome: true },
      });
    });

    it("setHomeFeatured refuses a 4th with the pt-PT message", async () => {
      people.findOneBy.mockResolvedValue({ id: "p4", role: "FIGHTER", featuredOnHome: false });
      people.count.mockResolvedValue(3);
      await expect(service.setHomeFeatured("p4", { featuredOnHome: true })).rejects.toThrow(
        homeFeaturedLimitMessage("FIGHTER"),
      );
      expect(people.save).not.toHaveBeenCalled();
    });

    it("setHomeFeatured turns the flag on and invalidates", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH", featuredOnHome: false });
      people.save.mockImplementation(async (x) => x);
      await expect(service.setHomeFeatured("p1", { featuredOnHome: true })).resolves.toMatchObject({
        featuredOnHome: true,
      });
      expect(redis.del).toHaveBeenCalledWith(...ALL_PEOPLE_KEYS);
    });

    it("setHomeFeatured with no change does not write", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH", featuredOnHome: true });
      await service.setHomeFeatured("p1", { featuredOnHome: true });
      expect(people.save).not.toHaveBeenCalled();
      expect(redis.del).not.toHaveBeenCalled();
    });

    it("moving a featured person to the other role re-checks that role's limit", async () => {
      people.findOneBy.mockResolvedValue({
        id: "p1",
        role: "COACH",
        featuredOnHome: true,
        published: true,
        publicationConsent: true,
        name: "Ana",
        bio: "Bio",
      });
      people.count.mockResolvedValue(3);
      await expect(
        service.update("p1", {
          role: "FIGHTER",
          name: "Ana",
          bio: "Bio",
          featuredOnHome: true,
          published: true,
          publicationConsent: true,
        } as never),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(people.count).toHaveBeenCalledWith({
        where: expect.objectContaining({ role: "FIGHTER", featuredOnHome: true }),
      });
      expect(people.save).not.toHaveBeenCalled();
    });
  });
});
