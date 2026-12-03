import { beforeEach, describe, expect, it, vi } from "vitest";
import { GalleryService } from "./gallery.service";

describe("GalleryService", () => {
  const items = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  let service: GalleryService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new GalleryService(items as never, redis as never);
  });

  it("listAdmin reads repository", async () => {
    items.find.mockResolvedValue([]);
    await service.listAdmin();
    expect(items.find).toHaveBeenCalled();
  });

  it("create invalidates cache", async () => {
    items.save.mockResolvedValue({ id: "g1" });
    await service.create({ imageKey: "k" } as never);
    expect(redis.del).toHaveBeenCalledWith("public:gallery");
  });

  it("update invalidates cache", async () => {
    items.findOneBy.mockResolvedValue({ id: "g1" });
    items.save.mockResolvedValue({ id: "g1" });
    await service.update("g1", { imageKey: "k2" } as never);
    expect(redis.del).toHaveBeenCalledWith("public:gallery");
  });
});
