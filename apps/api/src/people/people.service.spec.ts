import { beforeEach, describe, expect, it, vi } from "vitest";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { homeFeaturedLimitMessage } from "@vh/shared";
import {
  PERSON_CONSENT_REQUIRED,
  PERSON_MODALITY_INVALID,
  PERSON_PRIMARY_NOT_IN_SELECTION,
  PERSON_PRIMARY_REQUIRED,
  PeopleService,
} from "./people.service";
import { PUBLIC_PERSON_WHERE } from "./people.public";

const ALL_PEOPLE_KEYS = ["public:people:all", "public:people:FIGHTER", "public:people:COACH"];

function makeListPublicQb(rows: unknown[]) {
  const qb = {
    select: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    addOrderBy: vi.fn().mockReturnThis(),
    getMany: vi.fn().mockResolvedValue(rows),
  };
  return qb;
}

function mockModalityQuery(raw: Array<{ personId: string; id: string; name: string; slug: string }>) {
  return {
    innerJoin: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    addSelect: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    addOrderBy: vi.fn().mockReturnThis(),
    getRawMany: vi.fn().mockResolvedValue(raw),
  };
}

describe("PeopleService", () => {
  const people = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
    count: vi.fn(),
    createQueryBuilder: vi.fn(),
    update: vi.fn(),
  };
  const personModalities = {
    createQueryBuilder: vi.fn(),
    delete: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
  };
  const modalities = { find: vi.fn() };
  const dataSource = {
    transaction: vi.fn(async (cb: (manager: { withRepository: (r: unknown) => unknown }) => unknown) =>
      cb({ withRepository: (repo: unknown) => repo }),
    ),
  };
  const redis = {
    getJson: vi.fn(),
    setJson: vi.fn(),
    del: vi.fn(),
    client: { keys: vi.fn().mockResolvedValue(ALL_PEOPLE_KEYS) },
  };
  const translations = { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() };
  let service: PeopleService;

  beforeEach(() => {
    vi.clearAllMocks();
    people.count.mockResolvedValue(0);
    personModalities.createQueryBuilder.mockReturnValue(mockModalityQuery([]));
    personModalities.delete.mockResolvedValue({});
    personModalities.save.mockResolvedValue([]);
    people.createQueryBuilder.mockImplementation((alias?: string) => {
      if (alias === "p") return makeListPublicQb([]);
      return {
        select: vi.fn().mockReturnValue({ getRawOne: vi.fn().mockResolvedValue({ max: null }) }),
      };
    });
    service = new PeopleService(
      people as never,
      personModalities as never,
      modalities as never,
      dataSource as never,
      redis as never,
      translations as never,
    );
  });

  describe("listPublic", () => {
    it("returns cached data on hit", async () => {
      const cached = [{ id: "p1", name: "Ana", modalityIds: [], primaryModalityId: null, modalities: [] }];
      redis.getJson.mockResolvedValue(cached);
      await expect(service.listPublic()).resolves.toEqual(cached);
      expect(people.createQueryBuilder).not.toHaveBeenCalled();
    });

    it("loads published+consent rows, enriches modalities, and caches on miss", async () => {
      redis.getJson.mockResolvedValue(null);
      const rows = [{ id: "p1", modalityId: "m1", name: "Ana" }];
      people.createQueryBuilder.mockReturnValue(makeListPublicQb(rows));
      personModalities.createQueryBuilder.mockReturnValue(
        mockModalityQuery([{ personId: "p1", id: "m1", name: "Boxe", slug: "boxe" }]),
      );
      const result = await service.listPublic();
      expect(result[0]).toMatchObject({
        id: "p1",
        modalityIds: ["m1"],
        primaryModalityId: "m1",
        modalities: [{ id: "m1", name: "Boxe", slug: "boxe" }],
      });
      const qb = people.createQueryBuilder.mock.results[0].value;
      expect(qb.where).toHaveBeenCalledWith("p.published = :published", {
        published: PUBLIC_PERSON_WHERE.published,
      });
      expect(qb.andWhere).toHaveBeenCalledWith("p.publicationConsent = :consent", {
        consent: PUBLIC_PERSON_WHERE.publicationConsent,
      });
      expect(redis.setJson).toHaveBeenCalledWith("public:people:all", result, 120);
    });

    it("by role uses the role cache key", async () => {
      redis.getJson.mockResolvedValue(null);
      people.createQueryBuilder.mockReturnValue(makeListPublicQb([]));
      await service.listPublic("COACH" as never);
      const qb = people.createQueryBuilder.mock.results[0].value;
      expect(qb.andWhere).toHaveBeenCalledWith("p.role = :role", { role: "COACH" });
      expect(redis.setJson).toHaveBeenCalledWith("public:people:COACH", [], 120);
    });

    it("filters by modality slug and includes it in the cache key", async () => {
      redis.getJson.mockResolvedValue(null);
      people.createQueryBuilder.mockReturnValue(makeListPublicQb([]));
      await service.listPublic("FIGHTER" as never, "boxe");
      const qb = people.createQueryBuilder.mock.results[0].value;
      expect(qb.innerJoin).toHaveBeenCalled();
      expect(redis.setJson).toHaveBeenCalledWith("public:people:FIGHTER:boxe", [], 120);
    });

    it("orders modalities with the principal first", async () => {
      redis.getJson.mockResolvedValue(null);
      people.createQueryBuilder.mockReturnValue(
        makeListPublicQb([{ id: "p1", modalityId: "m2", name: "Eva" }]),
      );
      personModalities.createQueryBuilder.mockReturnValue(
        mockModalityQuery([
          { personId: "p1", id: "m1", name: "Muay Thai", slug: "muay-thai" },
          { personId: "p1", id: "m2", name: "Boxe", slug: "boxe" },
        ]),
      );
      const [row] = await service.listPublic();
      expect(row.modalities.map((m) => m.id)).toEqual(["m2", "m1"]);
      expect(row.modalityIds).toEqual(["m2", "m1"]);
    });
  });

  it("get throws NotFoundException when missing", async () => {
    people.findOneBy.mockResolvedValue(null);
    await expect(service.get("missing")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("create requires publication consent when publishing", async () => {
    await expect(
      service.create({ name: "Ana", published: true, publicationConsent: false } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it("create with consent invalidates all public people cache keys", async () => {
    people.save.mockResolvedValue({ id: "p1" });
    people.findOneBy.mockResolvedValue({ id: "p1", modalityId: null });
    await service.create({
      name: "Ana",
      role: "COACH",
      bio: "Bio",
      published: true,
      publicationConsent: true,
    } as never);
    expect(redis.client.keys).toHaveBeenCalledWith("public:people:*");
    expect(redis.del).toHaveBeenCalledWith(...ALL_PEOPLE_KEYS);
  });

  describe("modalities on create/update", () => {
    beforeEach(() => {
      modalities.find.mockResolvedValue([
        { id: "m1", name: "Boxe", slug: "boxe", order: 1 },
        { id: "m2", name: "Muay Thai", slug: "muay-thai", order: 2 },
      ]);
    });

    it("requires principal when several modalities are selected", async () => {
      await expect(
        service.create({
          role: "FIGHTER",
          name: "Ana",
          bio: "Bio",
          published: false,
          publicationConsent: false,
          modalityIds: ["m1", "m2"],
        } as never),
      ).rejects.toThrow(PERSON_PRIMARY_REQUIRED);
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it("rejects principal outside the selection", async () => {
      await expect(
        service.create({
          role: "FIGHTER",
          name: "Ana",
          bio: "Bio",
          published: false,
          publicationConsent: false,
          modalityIds: ["m1", "m2"],
          primaryModalityId: "m9",
        } as never),
      ).rejects.toThrow(PERSON_PRIMARY_NOT_IN_SELECTION);
    });

    it("auto-sets principal when only one modality is selected", async () => {
      modalities.find.mockResolvedValue([{ id: "m1", name: "Boxe", slug: "boxe", order: 1 }]);
      people.save.mockResolvedValue({ id: "p1" });
      people.findOneBy.mockResolvedValue({ id: "p1", modalityId: "m1" });
      personModalities.createQueryBuilder.mockReturnValue(
        mockModalityQuery([{ personId: "p1", id: "m1", name: "Boxe", slug: "boxe" }]),
      );
      await service.create({
        role: "COACH",
        name: "Ana",
        bio: "Bio",
        published: false,
        publicationConsent: false,
        modalityIds: ["m1"],
      } as never);
      expect(personModalities.delete).toHaveBeenCalledWith({ personId: "p1" });
      expect(personModalities.save).toHaveBeenCalled();
      expect(people.update).toHaveBeenCalledWith("p1", { modalityId: "m1" });
    });

    it("rejects unpublished or unknown modalities", async () => {
      modalities.find.mockResolvedValue([{ id: "m1", name: "Boxe", slug: "boxe", order: 1 }]);
      people.save.mockResolvedValue({ id: "p1" });
      await expect(
        service.create({
          role: "COACH",
          name: "Ana",
          bio: "Bio",
          published: false,
          publicationConsent: false,
          modalityIds: ["m1", "m2"],
          primaryModalityId: "m1",
        } as never),
      ).rejects.toThrow(PERSON_MODALITY_INVALID);
    });

    it("sync replaces join rows (no duplicate pairs on re-save)", async () => {
      people.save.mockResolvedValue({ id: "p1" });
      people.findOneBy.mockResolvedValue({ id: "p1", modalityId: "m2" });
      personModalities.createQueryBuilder.mockReturnValue(
        mockModalityQuery([
          { personId: "p1", id: "m2", name: "Muay Thai", slug: "muay-thai" },
          { personId: "p1", id: "m1", name: "Boxe", slug: "boxe" },
        ]),
      );
      await service.create({
        role: "FIGHTER",
        name: "Ana",
        bio: "Bio",
        published: false,
        publicationConsent: false,
        modalityIds: ["m1", "m2"],
        primaryModalityId: "m2",
      } as never);
      expect(personModalities.delete).toHaveBeenCalledWith({ personId: "p1" });
      expect(personModalities.save).toHaveBeenCalledWith([
        { personId: "p1", modalityId: "m1" },
        { personId: "p1", modalityId: "m2" },
      ]);
    });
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
      modalityId: null,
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
    expect(result).toMatchObject({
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
      modalityIds: [],
      primaryModalityId: null,
      modalities: [],
    });
    expect(redis.del).toHaveBeenCalledWith(...ALL_PEOPLE_KEYS);
  });

  it("update still applies explicit null (clears a field)", async () => {
    people.findOneBy.mockResolvedValue({
      id: "p1",
      photoKey: "people/ana.jpg",
      published: false,
      publicationConsent: false,
      modalityId: null,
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
      modalityId: null,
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
      modalityId: null,
    });
    people.save.mockImplementation(async (entity) => entity);
    await service.update("p1", { bio: "Nova bio" } as never);
    expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith("person", "p1");
  });

  it("listAdmin orders by role then sortOrder and enriches modalities", async () => {
    people.find.mockResolvedValue([{ id: "p1", modalityId: "m1" }]);
    personModalities.createQueryBuilder.mockReturnValue(
      mockModalityQuery([{ personId: "p1", id: "m1", name: "Boxe", slug: "boxe" }]),
    );
    const rows = await service.listAdmin();
    expect(people.find).toHaveBeenCalledWith({ order: { role: "ASC", sortOrder: "ASC" } });
    expect(rows[0].modalities).toEqual([{ id: "m1", name: "Boxe", slug: "boxe" }]);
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
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it("fighters and coaches are counted apart", async () => {
      people.count.mockResolvedValue(0);
      people.save.mockImplementation(async (x) => ({ ...x, id: "p-new" }));
      people.findOneBy.mockResolvedValue({ id: "p-new", modalityId: null });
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
      people.findOneBy.mockResolvedValue({ id: "p4", role: "FIGHTER", featuredOnHome: false, modalityId: null });
      people.count.mockResolvedValue(3);
      await expect(service.setHomeFeatured("p4", { featuredOnHome: true })).rejects.toThrow(
        homeFeaturedLimitMessage("FIGHTER"),
      );
      expect(people.save).not.toHaveBeenCalled();
    });

    it("setHomeFeatured turns the flag on and invalidates", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH", featuredOnHome: false, modalityId: null });
      people.save.mockImplementation(async (x) => x);
      await expect(service.setHomeFeatured("p1", { featuredOnHome: true })).resolves.toMatchObject({
        featuredOnHome: true,
        modalityIds: [],
      });
      expect(redis.del).toHaveBeenCalledWith(...ALL_PEOPLE_KEYS);
    });

    it("setHomeFeatured with no change does not write", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH", featuredOnHome: true, modalityId: null });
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
        modalityId: null,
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
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });
  });
});