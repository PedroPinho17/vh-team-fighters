import { beforeEach, describe, expect, it, vi } from "vitest";
import { PlanKind } from "@vh/database";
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
  const modalities = repoMock({
    find: vi.fn().mockResolvedValue([
      { name: "Boxe", shortDescription: "Treino", description: "Desc longa" },
    ]),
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
        tier: "GOLD",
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
      ["association", "sponsors", "faq", "payments"].includes(key),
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
      { name: "Acme", tier: "GOLD", websiteUrl: "https://acme.example" },
    ]);
    const blob = JSON.stringify(ctx);
    expect(blob).not.toMatch(/amountCents|counterpartNotes|startsAt|endsAt|99999|SECRET/);
    expect(sponsors.find).toHaveBeenCalledWith(
      expect.objectContaining({
        select: ["name", "tier", "websiteUrl"],
      }),
    );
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

  it("returns Redis-cached context without hitting repositories", async () => {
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
  });
});
