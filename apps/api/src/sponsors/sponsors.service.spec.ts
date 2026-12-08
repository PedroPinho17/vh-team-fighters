import { beforeEach, describe, expect, it, vi } from "vitest";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { SponsorTier, UserRole } from "@vh/database";
import { SponsorsService } from "./sponsors.service";

const fullSponsor = {
  id: "s1",
  name: "Acme",
  logoUrl: "https://cdn.example/logo.png",
  websiteUrl: "https://acme.example",
  tier: SponsorTier.OURO,
  order: 1,
  active: true,
  amountCents: 50000,
  counterpartNotes: "Banner no ringue",
  startsAt: new Date("2026-01-01"),
  endsAt: new Date("2026-12-31"),
  createdAt: new Date("2026-01-01"),
  updatedAt: new Date("2026-01-02"),
};

describe("SponsorsService", () => {
  const sponsors = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const redis = {
    getJson: vi.fn(),
    setJson: vi.fn(),
    del: vi.fn(),
  };
  let service: SponsorsService;

  beforeEach(() => {
    vi.clearAllMocks();
    sponsors.createQueryBuilder.mockReturnValue({
      select: vi.fn().mockReturnValue({ getRawOne: vi.fn().mockResolvedValue({ max: null }) }),
    });
    service = new SponsorsService(sponsors as never, redis as never);
  });

  it("toPublic never exposes internal fields", () => {
    const pub = SponsorsService.toPublic(fullSponsor as never);
    expect(pub).toEqual({
      id: "s1",
      name: "Acme",
      logoUrl: "https://cdn.example/logo.png",
      websiteUrl: "https://acme.example",
      tier: SponsorTier.OURO,
      order: 1,
    });
    expect(pub).not.toHaveProperty("amountCents");
    expect(pub).not.toHaveProperty("counterpartNotes");
    expect(pub).not.toHaveProperty("startsAt");
    expect(pub).not.toHaveProperty("endsAt");
    expect(pub).not.toHaveProperty("active");
  });

  it("listPublic returns public DTOs and caches them", async () => {
    redis.getJson.mockResolvedValue(null);
    sponsors.find.mockResolvedValue([fullSponsor]);
    const result = await service.listPublic();
    expect(result[0]).not.toHaveProperty("amountCents");
    expect(redis.setJson).toHaveBeenCalledWith(
      "public:sponsors",
      result,
      120,
    );
  });

  it("listPublic falls back to Postgres when Redis fails", async () => {
    redis.getJson.mockRejectedValue(new Error("redis down"));
    sponsors.find.mockResolvedValue([fullSponsor]);
    const result = await service.listPublic();
    expect(result).toHaveLength(1);
    expect(sponsors.find).toHaveBeenCalled();
  });

  it("listAdmin strips internals for EDITOR", async () => {
    sponsors.find.mockResolvedValue([fullSponsor]);
    const rows = await service.listAdmin(UserRole.EDITOR);
    expect(rows[0]).not.toHaveProperty("amountCents");
    expect(rows[0]).toMatchObject({ name: "Acme", active: true });
  });

  it("listAdmin returns full row for ADMIN", async () => {
    sponsors.find.mockResolvedValue([fullSponsor]);
    const rows = await service.listAdmin(UserRole.ADMIN);
    expect(rows[0]).toHaveProperty("amountCents", 50000);
    expect(rows[0]).toHaveProperty("counterpartNotes");
  });

  it.each(["NONE", "SOME_FUTURE_ROLE", undefined])(
    "fails closed for role %s: restricted list and no internal writes",
    async (role) => {
      sponsors.find.mockResolvedValue([fullSponsor]);
      const rows = await service.listAdmin(role as never);
      expect(rows[0]).not.toHaveProperty("amountCents");
      expect(rows[0]).not.toHaveProperty("counterpartNotes");
      await expect(
        service.create(
          { name: "X", logoUrl: "/l.png", tier: "OURO", amountCents: 1 } as never,
          role as never,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    },
  );

  it("SUPER_ADMIN gets full rows", async () => {
    sponsors.find.mockResolvedValue([fullSponsor]);
    const rows = await service.listAdmin(UserRole.SUPER_ADMIN);
    expect(rows[0]).toHaveProperty("amountCents", 50000);
  });

  it("EDITOR cannot create with internal fields", async () => {
    await expect(
      service.create(
        {
          name: "X",
          logoUrl: "l",
          tier: SponsorTier.PRATA,
          amountCents: 100,
        } as never,
        UserRole.EDITOR,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(sponsors.save).not.toHaveBeenCalled();
  });

  it("ADMIN can create with internal fields", async () => {
    sponsors.save.mockImplementation(async (x) => ({ ...fullSponsor, ...x, id: "s2" }));
    const saved = await service.create(
      {
        name: "X",
        logoUrl: "l",
        tier: SponsorTier.PRATA,
        amountCents: 100,
        counterpartNotes: "nota",
        startsAt: "2026-02-01",
        endsAt: null,
      } as never,
      UserRole.ADMIN,
    );
    expect(saved).toHaveProperty("amountCents");
    expect(redis.del).toHaveBeenCalledWith("public:sponsors");
  });

  it("EDITOR update rejects internal fields and preserves omitted public fields", async () => {
    sponsors.findOneBy.mockResolvedValue({ ...fullSponsor });
    await expect(
      service.update(
        "s1",
        {
          name: "Acme 2",
          logoUrl: fullSponsor.logoUrl,
          tier: SponsorTier.OURO,
          amountCents: 1,
        } as never,
        UserRole.EDITOR,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    sponsors.save.mockImplementation(async (entity) => entity);
    const result = await service.update(
      "s1",
      {
        name: "Acme 2",
        logoUrl: fullSponsor.logoUrl,
        tier: SponsorTier.OURO,
        websiteUrl: undefined,
        active: undefined,
      } as never,
      UserRole.EDITOR,
    );
    expect(result).toMatchObject({
      name: "Acme 2",
      websiteUrl: "https://acme.example",
      active: true,
    });
    expect(result).not.toHaveProperty("amountCents");
  });

  it("ADMIN update can change internal fields", async () => {
    sponsors.findOneBy.mockResolvedValue({ ...fullSponsor });
    sponsors.save.mockImplementation(async (entity) => entity);
    const result = await service.update(
      "s1",
      {
        name: "Acme",
        logoUrl: fullSponsor.logoUrl,
        tier: SponsorTier.OURO,
        amountCents: 9900,
      } as never,
      UserRole.ADMIN,
    );
    expect(result).toHaveProperty("amountCents", 9900);
  });

  it("getAdmin returns the full row for ADMIN and the restricted view for EDITOR", async () => {
    sponsors.findOneBy.mockResolvedValue({ ...fullSponsor });
    const full = await service.getAdmin("s1", UserRole.ADMIN);
    expect(full).toHaveProperty("amountCents", 50000);
    const restricted = await service.getAdmin("s1", UserRole.EDITOR);
    expect(restricted).not.toHaveProperty("amountCents");
    expect(restricted).not.toHaveProperty("counterpartNotes");
    expect(restricted).toHaveProperty("active", true);
  });

  it("getAdmin throws NotFoundException when missing", async () => {
    sponsors.findOneBy.mockResolvedValue(null);
    await expect(service.getAdmin("x", UserRole.ADMIN)).rejects.toBeInstanceOf(NotFoundException);
  });

  it("remove throws NotFound", async () => {
    sponsors.findOneBy.mockResolvedValue(null);
    await expect(service.remove("missing")).rejects.toBeInstanceOf(NotFoundException);
  });
});
