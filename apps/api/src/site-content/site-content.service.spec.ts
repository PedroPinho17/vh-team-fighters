import { beforeEach, describe, expect, it, vi } from "vitest";
import { SiteContentService } from "./site-content.service";

describe("SiteContentService", () => {
  const settings = {
    find: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
  };
  const pages = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
  };
  const modalities = { find: vi.fn() };
  const faq = { find: vi.fn() };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  const modules = { isEnabled: vi.fn() };
  let service: SiteContentService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new SiteContentService(
      settings as never,
      pages as never,
      modalities as never,
      faq as never,
      redis as never,
      modules as never,
    );
  });

  it("getPublicBundle falls back to Postgres when Redis fails", async () => {
    redis.getJson.mockRejectedValue(new Error("down"));
    settings.find.mockResolvedValue([{ id: "1", clubName: "VH" }]);
    pages.find.mockResolvedValue([{ key: "sobre", title: "Sobre" }]);
    modalities.find.mockResolvedValue([]);
    modules.isEnabled.mockResolvedValue(false);
    const bundle = await service.getPublicBundle();
    expect(bundle).toMatchObject({
      settings: { clubName: "VH" },
      pages: { sobre: { title: "Sobre" } },
      faq: [],
    });
    expect(faq.find).not.toHaveBeenCalled();
  });

  it("includes published FAQ when faq module is enabled", async () => {
    redis.getJson.mockResolvedValue(null);
    settings.find.mockResolvedValue([]);
    pages.find.mockResolvedValue([]);
    modalities.find.mockResolvedValue([]);
    modules.isEnabled.mockResolvedValue(true);
    faq.find.mockResolvedValue([{ id: "f1", question: "Q?" }]);
    const bundle = (await service.getPublicBundle()) as {
      faq: unknown[];
      settings: unknown;
    };
    expect(bundle.faq).toHaveLength(1);
    expect(bundle.settings).toBeNull();
  });

  it("updateSettings preserves omitted fields via stripUndefined", async () => {
    settings.find.mockResolvedValue([
      {
        id: "1",
        clubName: "VH Team Fighters",
        footerSlogan: "Kickboxing com atitude",
        associationAddress: "Rua São Roque 214, 4525-099 Várzea/Canedo",
      },
    ]);
    settings.save.mockImplementation(async (entity) => entity);
    const saved = await service.updateSettings({
      clubName: "VH Team Fighters",
      footerSlogan: undefined,
    } as never);
    expect(saved).toMatchObject({
      clubName: "VH Team Fighters",
      footerSlogan: "Kickboxing com atitude",
      associationAddress: "Rua São Roque 214, 4525-099 Várzea/Canedo",
    });
    expect(redis.del).toHaveBeenCalledWith("public:site-content");
  });
});
