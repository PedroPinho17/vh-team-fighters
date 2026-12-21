import { beforeEach, describe, expect, it, vi } from "vitest";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import {
  PERSON_CONSENT_REQUIRED,
  PERSON_MODALITY_INVALID,
  PERSON_PRIMARY_NOT_IN_SELECTION,
  PERSON_PRIMARY_REQUIRED,
  MILESTONE_ORDER,
  PeopleService,
  cvDownloadFilename,
} from "./people.service";
import { PERSON_CAREER_COACH_ONLY, PERSON_MILESTONES_ROLE_ONLY } from "../media/media-folders";
import { PUBLIC_PERSON_WHERE } from "./people.public";

const ALL_PEOPLE_KEYS = ["public:people:all", "public:people:FIGHTER", "public:people:COACH"];
const INVALIDATED_PUBLIC_KEYS = [...ALL_PEOPLE_KEYS, "public:history", "public:site-content"];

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
    findOne: vi.fn(),
    findOneBy: vi.fn(),
    existsBy: vi.fn(),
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
  const milestones = {
    find: vi.fn(),
    findBy: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const credentials = {
    find: vi.fn(),
    findBy: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
    createQueryBuilder: vi.fn(),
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
  const media = {
    assertCvObjectValid: vi.fn(),
    tryDeleteCv: vi.fn(),
    tryGetObjectBuffer: vi.fn(),
  };
  let service: PeopleService;

  beforeEach(() => {
    vi.clearAllMocks();
    people.count.mockResolvedValue(0);
    personModalities.createQueryBuilder.mockReturnValue(mockModalityQuery([]));
    personModalities.delete.mockResolvedValue({});
    personModalities.save.mockResolvedValue([]);
    milestones.find.mockResolvedValue([]);
    credentials.find.mockResolvedValue([]);
    milestones.createQueryBuilder.mockReturnValue({
      select: vi.fn().mockReturnValue({ getRawOne: vi.fn().mockResolvedValue({ max: null }) }),
    });
    credentials.createQueryBuilder.mockReturnValue({
      select: vi.fn().mockReturnValue({ getRawOne: vi.fn().mockResolvedValue({ max: null }) }),
    });
    people.createQueryBuilder.mockImplementation((alias?: string) => {
      if (alias === "p") return makeListPublicQb([]);
      return {
        select: vi.fn().mockReturnValue({ getRawOne: vi.fn().mockResolvedValue({ max: null }) }),
      };
    });
    service = new PeopleService(
      people as never,
      personModalities as never,
      milestones as never,
      credentials as never,
      modalities as never,
      dataSource as never,
      redis as never,
      translations as never,
      media as never,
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

    it("strips career data for FIGHTER even when stored on the row", async () => {
      redis.getJson.mockResolvedValue(null);
      people.createQueryBuilder.mockReturnValue(
        makeListPublicQb([
          {
            id: "p1",
            role: "FIGHTER",
            name: "Ana",
            modalityId: null,
            yearsExperience: 12,
            rank: "cinto negro",
            foundedYear: 2010,
            championsSinceYear: 2015,
            cvPdfKey: "cvs/p1_uuid.pdf",
          },
        ]),
      );
      // API order (MILESTONE_ORDER): manual sortOrder first. Public athlete order is the
      // year, oldest first, keeping the manual order inside one year.
      milestones.find.mockResolvedValue([
        { id: "m3", personId: "p1", year: 2024, title: "Nacional", detail: "1.º lugar", highlight: true, sortOrder: 0, createdAt: new Date() },
        { id: "m2b", personId: "p1", year: 2021, title: "Segundo", detail: null, highlight: false, sortOrder: 1 },
        { id: "m2a", personId: "p1", year: 2021, title: "Primeiro", detail: null, highlight: false, sortOrder: 2 },
        { id: "m1", personId: "p1", year: 2019, title: "Estreia", detail: null, highlight: false, sortOrder: 3 },
      ]);
      credentials.find.mockResolvedValue([
        { id: "c1", personId: "p1", title: "Cert", sortOrder: 0 },
      ]);
      const [row] = await service.listPublic("FIGHTER" as never);
      expect(row).toMatchObject({
        id: "p1",
        role: "FIGHTER",
        yearsExperience: null,
        rank: null,
        foundedYear: null,
        championsSinceYear: null,
        credentials: [],
        hasCv: false,
      });
      expect(row).not.toHaveProperty("cvPdfKey");
      expect(row.milestones).toEqual([
        { id: "m1", year: 2019, title: "Estreia", detail: null, highlight: false },
        { id: "m2b", year: 2021, title: "Segundo", detail: null, highlight: false },
        { id: "m2a", year: 2021, title: "Primeiro", detail: null, highlight: false },
        { id: "m3", year: 2024, title: "Nacional", detail: "1.º lugar", highlight: true },
      ]);
    });

    it("keeps career data for COACH in the public payload", async () => {
      redis.getJson.mockResolvedValue(null);
      people.createQueryBuilder.mockReturnValue(
        makeListPublicQb([
          {
            id: "c1",
            role: "COACH",
            name: "Vítor",
            modalityId: null,
            yearsExperience: 30,
            rank: "cinto negro",
            foundedYear: 2017,
            championsSinceYear: 2018,
            cvPdfKey: "cvs/c1_uuid.pdf",
          },
        ]),
      );
      milestones.find.mockResolvedValue([]);
      credentials.find.mockResolvedValue([]);
      const [row] = await service.listPublic("COACH" as never);
      expect(row).toMatchObject({
        yearsExperience: 30,
        rank: "cinto negro",
        foundedYear: 2017,
        championsSinceYear: 2018,
        hasCv: true,
      });
    });
  });

  it("get throws NotFoundException when missing", async () => {
    people.findOneBy.mockResolvedValue(null);
    await expect(service.get("missing")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("create FIGHTER nulls career scalar fields", async () => {
    people.save.mockImplementation(async (entity) => ({ id: "p1", ...entity }));
    people.findOneBy.mockResolvedValue({
      id: "p1",
      role: "FIGHTER",
      name: "Ana",
      modalityId: null,
      yearsExperience: null,
      rank: null,
      foundedYear: null,
      championsSinceYear: null,
    });
    await service.create({
      role: "FIGHTER",
      name: "Ana",
      bio: "Bio",
      published: false,
      publicationConsent: false,
      yearsExperience: 10,
      rank: "cinto negro",
      foundedYear: 2010,
      championsSinceYear: 2012,
    } as never);
    expect(people.create).toHaveBeenCalledWith(
      expect.objectContaining({
        role: "FIGHTER",
        yearsExperience: null,
        rank: null,
        foundedYear: null,
        championsSinceYear: null,
      }),
    );
  });

  it("update COACH→FIGHTER nulls career scalars but keeps cvPdfKey on the entity", async () => {
    people.findOneBy.mockResolvedValue({
      id: "p1",
      role: "COACH",
      name: "Ana",
      bio: "Bio",
      published: true,
      publicationConsent: true,
      publicationConsentAt: new Date("2025-01-01T00:00:00Z"),
      featuredOnHome: false,
      modalityId: null,
      yearsExperience: 12,
      rank: "dan",
      foundedYear: 2010,
      championsSinceYear: 2015,
      cvPdfKey: "cvs/p1_uuid.pdf",
    });
    people.save.mockImplementation(async (entity) => entity);
    const result = await service.update("p1", {
      role: "FIGHTER",
      name: "Ana",
      bio: "Bio",
      published: true,
      publicationConsent: true,
      yearsExperience: 12,
      rank: "dan",
      foundedYear: 2010,
      championsSinceYear: 2015,
    } as never);
    expect(people.save).toHaveBeenCalledWith(
      expect.objectContaining({
        role: "FIGHTER",
        yearsExperience: null,
        rank: null,
        foundedYear: null,
        championsSinceYear: null,
        cvPdfKey: "cvs/p1_uuid.pdf",
      }),
    );
    expect(result).toMatchObject({
      role: "FIGHTER",
      yearsExperience: null,
      cvPdfKey: "cvs/p1_uuid.pdf",
    });
  });

  it("create requires publication consent when publishing", async () => {
    await expect(
      service.create({ name: "Ana", published: true, publicationConsent: false } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it("create with consent invalidates people, history and site-content caches", async () => {
    people.save.mockResolvedValue({ id: "p1" });
    people.findOneBy.mockResolvedValue({ id: "p1", modalityId: null });
    await service.create({
      name: "Ana",
      role: "COACH",
      bio: "Bio",
      published: true,
      publicationConsent: true,
      publicationConsentBy: "Ana",
    } as never);
    expect(redis.client.keys).toHaveBeenCalledWith("public:people:*");
    expect(redis.del).toHaveBeenCalledWith(...INVALIDATED_PUBLIC_KEYS);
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
      publicationConsentAt: new Date("2025-01-01T00:00:00Z"),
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
    expect(redis.del).toHaveBeenCalledWith(...INVALIDATED_PUBLIC_KEYS);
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
    people.findOneBy.mockResolvedValue({ id: "p1", cvPdfKey: "cvs/old.pdf" });
    people.remove.mockResolvedValue({});
    milestones.find.mockResolvedValue([{ id: "m1" }]);
    credentials.find.mockResolvedValue([{ id: "c1" }]);
    await service.remove("p1");
    expect(translations.deleteForEntity).toHaveBeenCalledWith("person", "p1");
    expect(translations.deleteForEntity).toHaveBeenCalledWith("person_milestone", "m1");
    expect(translations.deleteForEntity).toHaveBeenCalledWith("person_credential", "c1");
    expect(media.tryDeleteCv).toHaveBeenCalledWith("cvs/old.pdf");
    expect(redis.del).toHaveBeenCalledWith(...INVALIDATED_PUBLIC_KEYS);
  });

  describe("career milestones and credentials", () => {
    it("rejects credentials and CV when the person is a FIGHTER", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "FIGHTER" });
      await expect(
        service.createCredential("p1", { title: "Cert" } as never),
      ).rejects.toMatchObject({
        response: { message: PERSON_CAREER_COACH_ONLY },
      });
      await expect(service.confirmCv("p1", { key: "cvs/p1_x.pdf" })).rejects.toMatchObject({
        response: { message: PERSON_CAREER_COACH_ONLY },
      });
      await expect(service.removeCv("p1")).rejects.toMatchObject({
        response: { message: PERSON_CAREER_COACH_ONLY },
      });
      expect(credentials.save).not.toHaveBeenCalled();
      expect(people.save).not.toHaveBeenCalled();
    });

    it("lets a FIGHTER list, create, update, reorder and delete milestones", async () => {
      people.findOneBy.mockResolvedValue({ id: "f1", role: "FIGHTER" });
      milestones.find.mockResolvedValue([]);
      milestones.save.mockImplementation(async (x) => (Array.isArray(x) ? x : { id: "m1", ...x }));
      await expect(service.listMilestones("f1")).resolves.toEqual([]);

      const created = await service.createMilestone("f1", {
        year: 2024,
        title: "Campeã nacional",
        detail: "−57 kg",
        highlight: true,
      } as never);
      expect(created).toMatchObject({ id: "m1", personId: "f1", title: "Campeã nacional" });
      expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith("person_milestone", "m1");

      milestones.findOneBy.mockResolvedValue({ id: "m1", personId: "f1", year: 2024, title: "A" });
      await service.updateMilestone("f1", "m1", { year: 2025, title: "B" } as never);
      expect(milestones.save).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: "m1", year: 2025, title: "B" }),
      );

      milestones.findBy.mockResolvedValue([{ id: "m1", personId: "f1", sortOrder: 0 }]);
      await service.reorderMilestones("f1", { items: [{ id: "m1", sortOrder: 3 }] });
      expect(milestones.save).toHaveBeenLastCalledWith([
        expect.objectContaining({ id: "m1", sortOrder: 3 }),
      ]);

      await expect(service.removeMilestone("f1", "m1")).resolves.toEqual({ ok: true });
      expect(milestones.remove).toHaveBeenCalled();
      expect(translations.deleteForEntity).toHaveBeenCalledWith("person_milestone", "m1");
      // Every mutation clears the public people caches, the athletes list included.
      expect(redis.del).toHaveBeenCalledWith(...INVALIDATED_PUBLIC_KEYS);
      expect(redis.del).toHaveBeenCalledTimes(4);
    });

    it("rejects milestones for a role outside COACH and FIGHTER", async () => {
      people.findOneBy.mockResolvedValue({ id: "x1", role: "MEMBER" });
      await expect(service.listMilestones("x1")).rejects.toMatchObject({
        response: { message: PERSON_MILESTONES_ROLE_ONLY },
      });
      expect(milestones.find).not.toHaveBeenCalled();
    });

    it("updateMilestone returns 404 when the item belongs to another person", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH" });
      milestones.findOneBy.mockResolvedValue({ id: "m1", personId: "other" });
      await expect(
        service.updateMilestone("p1", "m1", { year: 2020, title: "X" } as never),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(milestones.save).not.toHaveBeenCalled();
    });

    it("updateCredential returns 404 when the item belongs to another person", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH" });
      credentials.findOneBy.mockResolvedValue({ id: "c1", personId: "other" });
      await expect(
        service.updateCredential("p1", "c1", { title: "X" } as never),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("reorderMilestones updates sortOrder and invalidates cache", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH" });
      milestones.findBy.mockResolvedValue([
        { id: "m1", personId: "p1", sortOrder: 0 },
        { id: "m2", personId: "p1", sortOrder: 1 },
      ]);
      milestones.save.mockResolvedValue([]);
      milestones.find.mockResolvedValue([]);
      await service.reorderMilestones("p1", {
        items: [
          { id: "m1", sortOrder: 2 },
          { id: "m2", sortOrder: 1 },
        ],
      });
      expect(milestones.save).toHaveBeenCalled();
      expect(redis.del).toHaveBeenCalledWith(...INVALIDATED_PUBLIC_KEYS);
    });

    it("createMilestone refreshes translations and invalidates cache", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH" });
      milestones.save.mockResolvedValue({ id: "m1", personId: "p1", title: "Marco" });
      await service.createMilestone("p1", {
        year: 2020,
        title: "Marco",
      } as never);
      expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith(
        "person_milestone",
        "m1",
      );
      expect(redis.del).toHaveBeenCalledWith(...INVALIDATED_PUBLIC_KEYS);
    });

    it("listMilestones requires the person and the manual order wins over the year", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH" });
      milestones.find.mockResolvedValue([{ id: "m1", year: 2024 }]);
      await expect(service.listMilestones("p1")).resolves.toEqual([{ id: "m1", year: 2024 }]);
      expect(milestones.find).toHaveBeenCalledWith({
        where: { personId: "p1" },
        order: { sortOrder: "ASC", year: "DESC", createdAt: "ASC" },
      });
      expect(MILESTONE_ORDER).toEqual({ sortOrder: "ASC", year: "DESC", createdAt: "ASC" });
      // sortOrder is the first key: the order of keys is the order of the ORDER BY.
      expect(Object.keys(MILESTONE_ORDER)[0]).toBe("sortOrder");
    });

    it("reorderMilestones saves the new numbers and answers with the list in manual order", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH" });
      const m1 = { id: "m1", personId: "p1", year: 2024, sortOrder: 0 };
      const m2 = { id: "m2", personId: "p1", year: 2010, sortOrder: 0 };
      milestones.findBy.mockResolvedValue([m1, m2]);
      milestones.save.mockResolvedValue([]);
      const reordered = [
        { ...m2, sortOrder: 0 },
        { ...m1, sortOrder: 1 },
      ];
      milestones.find.mockResolvedValue(reordered);
      const result = await service.reorderMilestones("p1", {
        items: [
          { id: "m2", sortOrder: 0 },
          { id: "m1", sortOrder: 1 },
        ],
      });
      expect(milestones.save).toHaveBeenCalledWith([
        expect.objectContaining({ id: "m1", sortOrder: 1 }),
        expect.objectContaining({ id: "m2", sortOrder: 0 }),
      ]);
      expect(milestones.find).toHaveBeenLastCalledWith({
        where: { personId: "p1" },
        order: MILESTONE_ORDER,
      });
      expect(result.map((m) => m.id)).toEqual(["m2", "m1"]);
    });

    it("createMilestone puts a new year above the first older one and shifts the rest", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH" });
      const rows = [
        { id: "a", year: 2024, sortOrder: 0 },
        { id: "b", year: 2018, sortOrder: 1 },
        { id: "c", year: 2010, sortOrder: 2 },
      ];
      milestones.find.mockResolvedValue(rows);
      milestones.save.mockImplementation(async (x) => (Array.isArray(x) ? x : { id: "new", ...x }));
      await service.createMilestone("p1", { year: 2020, title: "Novo" } as never);
      // The new marco takes position 1; «b» and «c» move down by one; «a» is untouched.
      expect(milestones.save).toHaveBeenNthCalledWith(1, [
        expect.objectContaining({ id: "b", sortOrder: 2 }),
        expect.objectContaining({ id: "c", sortOrder: 3 }),
      ]);
      expect(milestones.create).toHaveBeenCalledWith(
        expect.objectContaining({ personId: "p1", year: 2020, sortOrder: 1 }),
      );
    });

    it("createMilestone appends after equal or newer years and keeps a manual order untouched", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH" });
      // Hand-ordered, not by year: the new 2005 marco is older than all, so it goes last.
      milestones.find.mockResolvedValue([
        { id: "a", year: 2010, sortOrder: 0 },
        { id: "b", year: 2024, sortOrder: 1 },
      ]);
      milestones.save.mockImplementation(async (x) => ({ id: "new", ...x }));
      await service.createMilestone("p1", { year: 2005, title: "Antigo" } as never);
      expect(milestones.create).toHaveBeenCalledWith(expect.objectContaining({ sortOrder: 2 }));
      // Nothing had to move, so there is no extra write for the others.
      expect(milestones.save).toHaveBeenCalledTimes(1);
    });

    it("createMilestone starts at 0 for a person without marcos and honours an explicit sortOrder", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH" });
      milestones.find.mockResolvedValue([]);
      milestones.save.mockImplementation(async (x) => ({ id: "new", ...x }));
      await service.createMilestone("p1", { year: 2020, title: "Primeiro" } as never);
      expect(milestones.create).toHaveBeenLastCalledWith(expect.objectContaining({ sortOrder: 0 }));
      milestones.find.mockClear();
      await service.createMilestone("p1", { year: 2021, title: "Fixo", sortOrder: 7 } as never);
      expect(milestones.create).toHaveBeenLastCalledWith(expect.objectContaining({ sortOrder: 7 }));
      expect(milestones.find).not.toHaveBeenCalled();
    });

    it("updateMilestone saves owned rows and refreshes translations", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH" });
      milestones.findOneBy.mockResolvedValue({
        id: "m1",
        personId: "p1",
        year: 2020,
        title: "Antigo",
      });
      milestones.save.mockImplementation(async (x) => x);
      await service.updateMilestone("p1", "m1", {
        year: 2021,
        title: "Novo",
        detail: "Detalhe",
        highlight: true,
      } as never);
      expect(milestones.save).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Novo", year: 2021, highlight: true }),
      );
      expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith(
        "person_milestone",
        "m1",
      );
    });

    it("removeMilestone deletes translations and invalidates", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH" });
      milestones.findOneBy.mockResolvedValue({ id: "m1", personId: "p1" });
      milestones.remove.mockResolvedValue({});
      await service.removeMilestone("p1", "m1");
      expect(translations.deleteForEntity).toHaveBeenCalledWith("person_milestone", "m1");
      expect(redis.del).toHaveBeenCalledWith(...INVALIDATED_PUBLIC_KEYS);
    });

    it("createCredential and updateCredential refresh translations", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH" });
      credentials.save.mockResolvedValue({ id: "c1", personId: "p1", title: "Dan" });
      await service.createCredential("p1", { title: "Dan" } as never);
      expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith(
        "person_credential",
        "c1",
      );

      credentials.findOneBy.mockResolvedValue({ id: "c1", personId: "p1", title: "Dan" });
      credentials.save.mockImplementation(async (x) => x);
      await service.updateCredential("p1", "c1", {
        title: "Dan II",
        issuer: "FPK",
        year: 2022,
      } as never);
      expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith(
        "person_credential",
        "c1",
      );
    });

    it("reorderCredentials updates sortOrder and invalidates cache", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH" });
      credentials.findBy.mockResolvedValue([
        { id: "c1", personId: "p1", sortOrder: 0 },
        { id: "c2", personId: "p1", sortOrder: 1 },
      ]);
      credentials.save.mockResolvedValue([]);
      credentials.find.mockResolvedValue([]);
      await service.reorderCredentials("p1", {
        items: [
          { id: "c1", sortOrder: 2 },
          { id: "c2", sortOrder: 1 },
        ],
      });
      expect(credentials.save).toHaveBeenCalled();
      expect(redis.del).toHaveBeenCalledWith(...INVALIDATED_PUBLIC_KEYS);
    });

    it("reorderMilestones rejects duplicate ids", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH" });
      await expect(
        service.reorderMilestones("p1", {
          items: [
            { id: "m1", sortOrder: 0 },
            { id: "m1", sortOrder: 1 },
          ],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(milestones.findBy).not.toHaveBeenCalled();
    });

    it("removeCredential deletes translations and invalidates", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH" });
      credentials.findOneBy.mockResolvedValue({ id: "c1", personId: "p1" });
      credentials.remove.mockResolvedValue({});
      await service.removeCredential("p1", "c1");
      expect(translations.deleteForEntity).toHaveBeenCalledWith("person_credential", "c1");
      expect(redis.del).toHaveBeenCalledWith(...INVALIDATED_PUBLIC_KEYS);
    });
  });

  describe("cvDownloadFilename / getPublicCv", () => {
    it("builds an ASCII-safe attachment filename", () => {
      expect(cvDownloadFilename("Vítor Hugo")).toBe("Vitor-Hugo-cv.pdf");
      expect(cvDownloadFilename("!!!")).toBe("cv-cv.pdf");
    });

    it("getPublicCv streams the stored PDF for a published coach", async () => {
      people.findOne.mockResolvedValue({
        id: "p1",
        name: "Ana",
        cvPdfKey: "cvs/p1_a.pdf",
      });
      media.tryGetObjectBuffer.mockResolvedValue(Buffer.from("%PDF-1.4"));
      await expect(service.getPublicCv("p1")).resolves.toEqual({
        buffer: Buffer.from("%PDF-1.4"),
        filename: "Ana-cv.pdf",
      });
      expect(people.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: "p1",
            role: "COACH",
            ...PUBLIC_PERSON_WHERE,
          }),
        }),
      );
    });

    it("getPublicCv returns 404 when there is no CV or the object is missing", async () => {
      people.findOne.mockResolvedValue({ id: "p1", name: "Ana", cvPdfKey: null });
      await expect(service.getPublicCv("p1")).rejects.toBeInstanceOf(NotFoundException);

      people.findOne.mockResolvedValue({ id: "p1", name: "Ana", cvPdfKey: "cvs/p1_a.pdf" });
      media.tryGetObjectBuffer.mockResolvedValue(null);
      await expect(service.getPublicCv("p1")).rejects.toBeInstanceOf(NotFoundException);
    });

    it("getPublicCv returns 404 for fighters (coach-only query)", async () => {
      people.findOne.mockResolvedValue(null);
      await expect(service.getPublicCv("fighter-1")).rejects.toBeInstanceOf(NotFoundException);
      expect(people.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: "fighter-1",
            role: "COACH",
          }),
        }),
      );
      expect(media.tryGetObjectBuffer).not.toHaveBeenCalled();
    });
  });

  describe("CV confirm / remove", () => {
    it("confirmCv validates the object, saves the key and deletes the previous CV", async () => {
      people.findOneBy
        .mockResolvedValueOnce({ id: "p1", role: "COACH", cvPdfKey: "cvs/p1_old.pdf" })
        .mockResolvedValue({ id: "p1", role: "COACH", cvPdfKey: "cvs/p1_new.pdf", modalityId: null });
      people.existsBy.mockResolvedValue(false);
      media.assertCvObjectValid.mockResolvedValue({ key: "cvs/p1_new.pdf", size: 10 });
      people.save.mockImplementation(async (x) => x);
      await service.confirmCv("p1", { key: "cvs/p1_new.pdf" });
      expect(media.assertCvObjectValid).toHaveBeenCalledWith("cvs/p1_new.pdf");
      expect(media.tryDeleteCv).toHaveBeenCalledWith("cvs/p1_old.pdf");
      expect(redis.del).toHaveBeenCalledWith(...INVALIDATED_PUBLIC_KEYS);
    });

    it("confirmCv does not save when magic validation fails", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH", cvPdfKey: null });
      people.existsBy.mockResolvedValue(false);
      media.assertCvObjectValid.mockRejectedValue(new BadRequestException("bad"));
      await expect(service.confirmCv("p1", { key: "cvs/p1_bad.pdf" })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(people.save).not.toHaveBeenCalled();
      expect(media.tryDeleteCv).not.toHaveBeenCalled();
    });

    it("confirmCv rejects keys not scoped to this person", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH", cvPdfKey: null });
      await expect(service.confirmCv("p1", { key: "cvs/other_x.pdf" })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(media.assertCvObjectValid).not.toHaveBeenCalled();
    });

    it("confirmCv rejects non-cvs keys without calling assert", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH", cvPdfKey: null });
      await expect(service.confirmCv("p1", { key: "people/x.pdf" })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(media.assertCvObjectValid).not.toHaveBeenCalled();
    });

    it("confirmCv rejects a key already used by another person", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH", cvPdfKey: null });
      people.existsBy.mockResolvedValue(true);
      await expect(service.confirmCv("p1", { key: "cvs/p1_shared.pdf" })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(media.assertCvObjectValid).not.toHaveBeenCalled();
    });

    it("removeCv clears the key, deletes the object and invalidates", async () => {
      people.findOneBy
        .mockResolvedValueOnce({ id: "p1", role: "COACH", cvPdfKey: "cvs/p1_old.pdf" })
        .mockResolvedValue({ id: "p1", role: "COACH", cvPdfKey: null, modalityId: null });
      people.save.mockImplementation(async (x) => x);
      await service.removeCv("p1");
      expect(media.tryDeleteCv).toHaveBeenCalledWith("cvs/p1_old.pdf");
      expect(redis.del).toHaveBeenCalledWith(...INVALIDATED_PUBLIC_KEYS);
    });
  });

  it("update queues a refresh of the stale DeepL translations", async () => {
    people.findOneBy.mockResolvedValue({
      id: "p1",
      bio: "Bio",
      published: true,
      publicationConsent: true,
      publicationConsentAt: new Date("2025-01-01T00:00:00Z"),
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

  describe("«Mostrar na página inicial» (no cap)", () => {
    const base = {
      name: "Ana",
      bio: "Bio",
      published: true,
      publicationConsent: true,
      publicationConsentBy: "Ana",
      featuredOnHome: true,
    };

    it("create can feature one more even when many of that role are already featured", async () => {
      people.count.mockResolvedValue(12);
      people.save.mockImplementation(async (x) => ({ ...x, id: "p-new" }));
      people.findOneBy.mockResolvedValue({ id: "p-new", modalityId: null, featuredOnHome: true });
      await expect(
        service.create({ ...base, role: "COACH" } as never),
      ).resolves.toMatchObject({ featuredOnHome: true });
      expect(people.count).not.toHaveBeenCalled();
      expect(dataSource.transaction).toHaveBeenCalled();
    });

    it("setHomeFeatured turns the flag on past the old limit of 3 and invalidates", async () => {
      people.findOneBy.mockResolvedValue({ id: "p9", role: "FIGHTER", featuredOnHome: false, modalityId: null });
      people.count.mockResolvedValue(8);
      people.save.mockImplementation(async (x) => x);
      await expect(service.setHomeFeatured("p9", { featuredOnHome: true })).resolves.toMatchObject({
        featuredOnHome: true,
        modalityIds: [],
      });
      expect(people.count).not.toHaveBeenCalled();
      expect(redis.del).toHaveBeenCalledWith(...INVALIDATED_PUBLIC_KEYS);
    });

    it("setHomeFeatured can turn the flag off", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH", featuredOnHome: true, modalityId: null });
      people.save.mockImplementation(async (x) => x);
      await expect(service.setHomeFeatured("p1", { featuredOnHome: false })).resolves.toMatchObject({
        featuredOnHome: false,
      });
    });

    it("setHomeFeatured with no change does not write", async () => {
      people.findOneBy.mockResolvedValue({ id: "p1", role: "COACH", featuredOnHome: true, modalityId: null });
      await service.setHomeFeatured("p1", { featuredOnHome: true });
      expect(people.save).not.toHaveBeenCalled();
      expect(redis.del).not.toHaveBeenCalled();
    });

    it("moving a featured person to the other role is not limited either", async () => {
      people.findOneBy.mockResolvedValue({
        id: "p1",
        role: "COACH",
        featuredOnHome: true,
        published: true,
        publicationConsent: true,
        publicationConsentAt: new Date("2025-01-01T00:00:00Z"),
        name: "Ana",
        bio: "Bio",
        modalityId: null,
      });
      people.count.mockResolvedValue(9);
      people.save.mockImplementation(async (x) => x);
      await expect(
        service.update("p1", { ...base, role: "FIGHTER" } as never),
      ).resolves.toBeDefined();
      expect(people.count).not.toHaveBeenCalled();
      expect(dataSource.transaction).toHaveBeenCalled();
    });
  });
});
