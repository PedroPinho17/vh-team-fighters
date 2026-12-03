import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundException } from "@nestjs/common";
import { HomeService } from "./home.service";

describe("HomeService", () => {
  const homes = {
    find: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  let service: HomeService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new HomeService(homes as never, redis as never);
  });

  it("getPublic cache miss stores result", async () => {
    redis.getJson.mockResolvedValue(null);
    const home = { id: "h1", heroTitle: "VH" };
    homes.find.mockResolvedValue([home]);
    await expect(service.getPublic()).resolves.toEqual(home);
    expect(redis.setJson).toHaveBeenCalledWith("public:home", home, 120);
  });

  it("getPublic throws when homepage missing", async () => {
    redis.getJson.mockResolvedValue(null);
    homes.find.mockResolvedValue([]);
    await expect(service.getPublic()).rejects.toBeInstanceOf(NotFoundException);
  });

  it("update on existing row invalidates cache", async () => {
    homes.find.mockResolvedValue([{ id: "h1" }]);
    homes.save.mockResolvedValue({ id: "h1" });
    await service.update({ heroTitle: "New" } as never);
    expect(redis.del).toHaveBeenCalledWith("public:home");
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
});
