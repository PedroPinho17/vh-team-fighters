import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundException } from "@nestjs/common";
import { HomeService } from "./home.service";
import { PUBLIC_HOME_CACHE_KEY } from "../common/cache-keys";

describe("HomeService", () => {
  const homes = {
    find: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  const translations = { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() };
  let service: HomeService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new HomeService(homes as never, redis as never, translations as never);
  });

  it("getPublic cache miss stores result", async () => {
    redis.getJson.mockResolvedValue(null);
    const home = { id: "h1", heroTitle: "VH" };
    homes.find.mockResolvedValue([home]);
    await expect(service.getPublic()).resolves.toEqual(home);
    expect(redis.setJson).toHaveBeenCalledWith(PUBLIC_HOME_CACHE_KEY, home, 120);
  });

  it("getPublic throws when homepage missing", async () => {
    redis.getJson.mockResolvedValue(null);
    homes.find.mockResolvedValue([]);
    await expect(service.getPublic()).rejects.toBeInstanceOf(NotFoundException);
  });

  it("update on existing row invalidates cache", async () => {
    homes.find.mockResolvedValue([{ id: "h1" }]);
    homes.save.mockResolvedValue({ id: "h1", logoKey: "branding/a.png" });
    await service.update({ heroTitle: "New" } as never);
    expect(redis.del).toHaveBeenCalledWith(PUBLIC_HOME_CACHE_KEY);
    expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith("site_home", "h1");
  });

  it("update with logo/favicon/hero keys invalidates public:home", async () => {
    homes.find.mockResolvedValue([{ id: "h1", logoKey: null }]);
    homes.save.mockResolvedValue({
      id: "h1",
      logoKey: "branding/logo.png",
      faviconKey: "branding/fav.png",
      heroImageKey: "home/hero.jpg",
    });
    await service.update({
      logoKey: "branding/logo.png",
      faviconKey: "branding/fav.png",
      heroImageKey: "home/hero.jpg",
    } as never);
    expect(redis.del).toHaveBeenCalledWith(PUBLIC_HOME_CACHE_KEY);
  });

  it("update persists heroImagePosition and invalidates cache", async () => {
    homes.find.mockResolvedValue([{ id: "h1", heroImagePosition: null }]);
    homes.save.mockImplementation(async (entity) => entity);
    const result = await service.update({ heroImagePosition: "top left" } as never);
    expect(result).toMatchObject({ id: "h1", heroImagePosition: "top left" });
    expect(redis.del).toHaveBeenCalledWith(PUBLIC_HOME_CACHE_KEY);
  });

  it("update persists heroImageMode and invalidates cache", async () => {
    homes.find.mockResolvedValue([{ id: "h1", heroImageMode: "BACKGROUND" }]);
    homes.save.mockImplementation(async (entity) => entity);
    const result = await service.update({ heroImageMode: "FEATURE" } as never);
    expect(result).toMatchObject({ id: "h1", heroImageMode: "FEATURE" });
    expect(redis.del).toHaveBeenCalledWith(PUBLIC_HOME_CACHE_KEY);
  });

  it("omitting heroImageMode keeps the stored value", async () => {
    homes.find.mockResolvedValue([{ id: "h1", heroImageMode: "FEATURE", heroTitle: "VH" }]);
    homes.save.mockImplementation(async (entity) => entity);
    const result = await service.update({ heroTitle: "VH Team" } as never);
    expect(result).toMatchObject({ id: "h1", heroTitle: "VH Team", heroImageMode: "FEATURE" });
  });

  it("invalidatePublicCache deletes Redis key", async () => {
    await service.invalidatePublicCache();
    expect(redis.del).toHaveBeenCalledWith(PUBLIC_HOME_CACHE_KEY);
  });

  it("after invalidate, getPublic does not serve the previous Redis payload", async () => {
    const stale = { id: "h1", heroImageKey: "home/old.jpg" };
    const fresh = { id: "h1", heroImageKey: "home/new.jpg" };
    redis.getJson.mockResolvedValueOnce(stale).mockResolvedValueOnce(null);
    homes.find.mockResolvedValue([fresh]);

    await expect(service.getPublic()).resolves.toEqual(stale);

    await service.invalidatePublicCache();
    await expect(service.getPublic()).resolves.toEqual(fresh);
    expect(redis.del).toHaveBeenCalledWith(PUBLIC_HOME_CACHE_KEY);
    expect(redis.setJson).toHaveBeenCalledWith(PUBLIC_HOME_CACHE_KEY, fresh, 120);
  });

  it("save succeeds and returns the stored row when Redis del fails", async () => {
    const saved = { id: "h1", heroImageKey: "home/new.jpg" };
    homes.find.mockResolvedValue([{ id: "h1", heroImageKey: "home/old.jpg" }]);
    homes.save.mockResolvedValue(saved);
    redis.del.mockRejectedValueOnce(new Error("ECONNREFUSED"));

    await expect(service.update({ heroImageKey: "home/new.jpg" } as never)).resolves.toEqual(saved);
    expect(homes.save).toHaveBeenCalledTimes(1);
    expect(redis.del).toHaveBeenCalledWith(PUBLIC_HOME_CACHE_KEY);
  });

  it("getPublic falls back to Postgres when Redis is down", async () => {
    const home = { id: "h1", heroImageKey: "home/new.jpg" };
    redis.getJson.mockRejectedValueOnce(new Error("ECONNREFUSED"));
    redis.setJson.mockRejectedValueOnce(new Error("ECONNREFUSED"));
    homes.find.mockResolvedValue([home]);

    await expect(service.getPublic()).resolves.toEqual(home);
  });

  it("PUT keeps omitted optional fields (logo/favicon) in the response", async () => {
    homes.find.mockResolvedValue([
      { id: "h1", heroTitle: "VH", logoKey: "branding/logo.png", faviconKey: "branding/fav.png" },
    ]);
    homes.save.mockImplementation(async (entity) => entity);
    const result = await service.update({
      heroTitle: "VH Team",
      logoKey: undefined,
      faviconKey: undefined,
      ctaSecondaryHref: null,
    } as never);
    expect(result).toEqual({
      id: "h1",
      heroTitle: "VH Team",
      logoKey: "branding/logo.png",
      faviconKey: "branding/fav.png",
      ctaSecondaryHref: null,
    });
  });

  it("getAdmin reads first row", async () => {
    homes.find.mockResolvedValue([{ id: "h1" }]);
    await service.getAdmin();
    expect(homes.find).toHaveBeenCalled();
  });

  it("update persists club pillars and heading", async () => {
    homes.find.mockResolvedValue([{ id: "h1", clubPillar1Title: null }]);
    homes.save.mockImplementation(async (entity) => entity);
    const result = await service.update({
      clubHeading: "O clube",
      clubLinkLabel: "Conhece a nossa história",
      clubPillar1Icon: "crosshair",
      clubPillar1Title: "Técnica",
      clubPillar1Text: "Fundamentos.",
      clubPillar2Icon: "dumbbell",
      clubPillar2Title: "Condição física",
      clubPillar2Text: "Força.",
      clubPillar3Icon: "shield",
      clubPillar3Title: "Mentalidade",
      clubPillar3Text: "Foco.",
    } as never);
    expect(result).toMatchObject({
      id: "h1",
      clubHeading: "O clube",
      clubPillar1Title: "Técnica",
      clubPillar2Icon: "dumbbell",
      clubPillar3Text: "Foco.",
    });
    expect(redis.del).toHaveBeenCalledWith(PUBLIC_HOME_CACHE_KEY);
  });

  it("update with null club pillars clears CMS values (public falls back to UI_COPY)", async () => {
    homes.find.mockResolvedValue([
      {
        id: "h1",
        clubHeading: "O clube",
        clubPillar1Title: "Técnica",
        clubPillar1Icon: "crosshair",
        clubPillar1Text: "Fundamentos.",
      },
    ]);
    homes.save.mockImplementation(async (entity) => entity);
    const result = await service.update({
      clubHeading: null,
      clubLinkLabel: null,
      clubPillar1Icon: null,
      clubPillar1Title: null,
      clubPillar1Text: null,
      clubPillar2Icon: null,
      clubPillar2Title: null,
      clubPillar2Text: null,
      clubPillar3Icon: null,
      clubPillar3Title: null,
      clubPillar3Text: null,
    } as never);
    expect(result).toMatchObject({
      id: "h1",
      clubHeading: null,
      clubPillar1Title: null,
      clubPillar1Icon: null,
    });
  });

  it("getPublic returns null club pillars when never edited", async () => {
    redis.getJson.mockResolvedValue(null);
    const home = {
      id: "h1",
      heroTitle: "VH",
      clubHeading: null,
      clubPillar1Title: null,
      clubPillar2Title: null,
      clubPillar3Title: null,
    };
    homes.find.mockResolvedValue([home]);
    await expect(service.getPublic()).resolves.toEqual(home);
  });
});
