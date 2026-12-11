import { beforeEach, describe, expect, it, vi } from "vitest";
import { Person, PlanKind } from "@vh/database";
import {
  publicChatContextCacheKey,
  publicChatFlagFingerprint,
} from "../common/cache-keys";
import { PublicChatContextService } from "./public-chat.context";

function repoMock(methods: Record<string, unknown> = {}) {
  return {
    find: vi.fn().mockResolvedValue([]),
    createQueryBuilder: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue([]),
    })),
    ...methods,
  };
}

describe("PublicChatContextService", () => {
  const modules = { isEnabled: vi.fn() };
  const redis = {
    getJson: vi.fn().mockResolvedValue(null),
    setJson: vi.fn().mockResolvedValue(undefined),
  };

  const settings = repoMock({
    find: vi.fn().mockResolvedValue([
      {
        clubName: "VH Team Fighters",
        footerSlogan: "Força",
        associationHours: "Seg 20h",
        associationAddress: "Associação X",
        associationInstagram: "https://ig",
        associationWhatsapp: "+351",
        createdAt: new Date(),
      },
    ]),
  });
  const contacts = repoMock({
    find: vi.fn().mockResolvedValue([
      {
        address: "Rua do Dojo",
        phone: "910000000",
        email: "info@vh.pt",
        openingHours: [],
        instagramUrl: null,
        facebookUrl: null,
        youtubeUrl: null,
      },
    ]),
  });
  const pages = repoMock();
  const priceGroups = { find: vi.fn().mockResolvedValue([]) };
  const people = { find: vi.fn().mockResolvedValue([]) };
  const modalities = repoMock({
    find: vi.fn().mockResolvedValue([
      { name: "Boxe", shortDescription: "Treino", description: "Desc longa" },
    ]),
    manager: { getRepository: (entity: unknown) => (entity === Person ? people : priceGroups) },
  });
  const slots = repoMock();
  const plans = repoMock({
    find: vi.fn().mockResolvedValue([
      {
        name: "Mensal",
        description: "Treino",
        billingCycle: "MONTHLY",
        amountCents: 4500,
        kind: PlanKind.TRAINING,
      },
    ]),
  });
  const faq = repoMock({
    find: vi.fn().mockResolvedValue([{ question: "Q?", answer: "A", category: "geral" }]),
  });
  const associationPosts = repoMock({
    find: vi.fn().mockResolvedValue([
      {
        title: "Noite",
        category: "EVENT",
        eventDate: new Date("2026-04-01"),
        description: "Jantar",
      },
    ]),
  });
  const sponsors = repoMock({
    find: vi.fn().mockResolvedValue([
      {
        name: "Acme",
        tier: "OURO",
        websiteUrl: "https://acme.example",
        amountCents: 99999,
        counterpartNotes: "SECRET",
        startsAt: new Date(),
        endsAt: new Date(),
      },
    ]),
  });

  let service: PublicChatContextService;

  beforeEach(() => {
    vi.clearAllMocks();
    redis.getJson.mockResolvedValue(null);
    modules.isEnabled.mockImplementation(async (key: string) =>
      ["association", "sponsors", "faq", "payments", "plans"].includes(key),
    );
    service = new PublicChatContextService(
      settings as never,
      contacts as never,
      pages as never,
      modalities as never,
      slots as never,
      plans as never,
      faq as never,
      associationPosts as never,
      sponsors as never,
      modules as never,
      redis as never,
    );
  });

  it("includes flagged public sections and never exposes sponsor contract fields", async () => {
    const ctx = await service.getContext();
    expect(ctx.club.associationAddress).toBe("Associação X");
    expect(ctx.faq).toHaveLength(1);
    expect(ctx.associationPosts).toHaveLength(1);
    expect(ctx.plans).toEqual([
      expect.objectContaining({ name: "Mensal", priceEuros: "45,00" }),
    ]);
    expect(ctx.sponsors).toEqual([
      { name: "Acme", tier: "OURO", websiteUrl: "https://acme.example" },
    ]);
    const blob = JSON.stringify(ctx);
    expect(blob).not.toMatch(/amountCents|counterpartNotes|startsAt|endsAt|99999|SECRET/);
    expect(sponsors.find).toHaveBeenCalledWith(
      expect.objectContaining({
        select: ["name", "tier", "websiteUrl"],
      }),
    );
  });

  it("with «plans» off the price list comes from the price groups, never from training plans", async () => {
    modules.isEnabled.mockImplementation(async (key: string) => key !== "plans");
    priceGroups.find.mockResolvedValueOnce([
      { id: "g1", name: "Striking", monthlyPriceCents: 3500, sortOrder: 1, active: true, amountPendingConfirmation: false },
    ]);
    modalities.find.mockResolvedValueOnce([]).mockResolvedValueOnce([
      { name: "Boxe", priceGroupId: "g1", published: true, order: 1 },
    ]);
    const ctx = await service.getContext();
    expect(ctx.plans).toEqual([
      {
        name: "Striking",
        description: "Boxe",
        billingCycle: "MONTHLY",
        periodicity: "mensal",
        priceEuros: "35,00",
        includedModalities: ["Boxe"],
      },
    ]);
    expect(plans.find).not.toHaveBeenCalled();
  });

  it("gives every schedule entry the class, modalities, weekday, times and public coaches", async () => {
    slots.find.mockResolvedValueOnce([
      {
        day: "WEDNESDAY",
        startTime: "18:30",
        endTime: "20:00",
        modality: "Muay Thai",
        level: null,
        note: null,
        slotModalities: [{ modalityId: "m1", modality: { name: "Muay Thai", published: true } }],
      },
    ]);
    modalities.find.mockResolvedValueOnce([{ id: "m1", name: "Muay Thai", shortDescription: "K1" }]);
    people.find.mockResolvedValueOnce([
      { name: "Mestre Rui", modalityId: null, personModalities: [{ modalityId: "m1" }] },
      { name: "Ana", modalityId: "m1", personModalities: [{ modalityId: "m1" }] },
    ]);
    const ctx = await service.getContext();
    expect(ctx.schedule).toEqual([
      {
        className: "Muay Thai",
        modalities: ["Muay Thai"],
        weekday: "quarta-feira",
        startTime: "18:30",
        endTime: "20:00",
        coaches: ["Mestre Rui", "Ana"],
      },
    ]);
    expect(ctx.modalities).toEqual([
      expect.objectContaining({ name: "Muay Thai", coaches: ["Mestre Rui", "Ana"] }),
    ]);
    expect(slots.find).toHaveBeenCalledWith(
      expect.objectContaining({ relations: { slotModalities: { modality: true } } }),
    );
    // Only coaches who are published with consent are ever asked for.
    expect(people.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ role: "COACH", published: true, publicationConsent: true }),
      }),
    );
  });

  it("tells each modality which plan includes it (price group list)", async () => {
    modules.isEnabled.mockImplementation(async (key: string) => key !== "plans");
    priceGroups.find.mockResolvedValueOnce([
      { id: "g1", name: "Striking", monthlyPriceCents: 3500, sortOrder: 1, active: true, amountPendingConfirmation: false },
    ]);
    modalities.find
      .mockResolvedValueOnce([{ id: "m2", name: "Kickboxing", shortDescription: "x" }])
      .mockResolvedValueOnce([
        { name: "Boxe", priceGroupId: "g1", published: true, order: 1 },
        { name: "Kickboxing", priceGroupId: "g1", published: true, order: 2 },
        { name: "Oculta", priceGroupId: "g1", published: false, order: 3 },
      ]);
    const ctx = await service.getContext();
    expect(ctx.plans[0]).toMatchObject({ includedModalities: ["Boxe", "Kickboxing"] });
    expect(ctx.modalities).toEqual([
      expect.objectContaining({ name: "Kickboxing", includedInPlans: ["Striking"] }),
    ]);
  });

  it("omits association, sponsors, faq and plans when flags are off", async () => {
    modules.isEnabled.mockResolvedValue(false);
    const ctx = await service.getContext();
    expect(ctx.club.associationAddress).toBeUndefined();
    expect(ctx.faq).toEqual([]);
    expect(ctx.associationPosts).toEqual([]);
    expect(ctx.sponsors).toEqual([]);
    expect(ctx.plans).toEqual([]);
    expect(plans.find).not.toHaveBeenCalled();
    expect(faq.find).not.toHaveBeenCalled();
    expect(sponsors.find).not.toHaveBeenCalled();
    expect(associationPosts.find).not.toHaveBeenCalled();
  });

  it("scopes Redis cache keys by active public flags (no cross-flag leakage)", async () => {
    const allOnKey = publicChatContextCacheKey({
      association: true,
      sponsors: true,
      faq: true,
      payments: true,
    });
    expect(allOnKey).toBe("public-chat:context:1111");
    expect(publicChatFlagFingerprint({
      association: false,
      sponsors: true,
      faq: false,
      payments: true,
    })).toBe("0101");

    await service.getContext();
    expect(redis.getJson).toHaveBeenCalledWith(allOnKey);
    expect(redis.setJson).toHaveBeenCalledWith(allOnKey, expect.any(Object), 60);

    vi.clearAllMocks();
    redis.getJson.mockResolvedValue(null);
    modules.isEnabled.mockImplementation(async (key: string) => key === "payments");

    const paymentsOnlyKey = publicChatContextCacheKey({
      association: false,
      sponsors: false,
      faq: false,
      payments: true,
    });
    expect(paymentsOnlyKey).toBe("public-chat:context:0001");
    await service.getContext();
    expect(redis.getJson).toHaveBeenCalledWith(paymentsOnlyKey);
    expect(redis.setJson).toHaveBeenCalledWith(paymentsOnlyKey, expect.any(Object), 60);
    expect(redis.getJson).not.toHaveBeenCalledWith(allOnKey);
  });

  it("returns Redis-cached context for the same flag fingerprint without hitting repositories", async () => {
    const cached = {
      club: { clubName: "Cached" },
      contact: null,
      pages: [],
      modalities: [],
      schedule: [],
      plans: [],
      faq: [],
      associationPosts: [],
      sponsors: [],
    };
    redis.getJson.mockResolvedValue(cached);
    const ctx = await service.getContext();
    expect(ctx).toEqual(cached);
    expect(settings.find).not.toHaveBeenCalled();
    expect(redis.getJson).toHaveBeenCalledWith("public-chat:context:1111");
  });
});
