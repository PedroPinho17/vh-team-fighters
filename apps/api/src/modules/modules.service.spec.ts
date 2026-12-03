import { beforeEach, describe, expect, it, vi } from "vitest";
import { ModulesService } from "./modules.service";

describe("ModulesService", () => {
  const flags = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    create: vi.fn((x) => x),
    save: vi.fn(),
  };
  const redis = {
    getJson: vi.fn(),
    setJson: vi.fn(),
    del: vi.fn(),
  };
  let service: ModulesService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ModulesService(flags as never, redis as never);
    flags.findOneBy.mockResolvedValue({ key: "events", enabled: true });
    flags.find.mockResolvedValue([{ key: "events", enabled: true }]);
    flags.save.mockImplementation(async (x) => x);
  });

  it("returns cached public map without hitting the database", async () => {
    redis.getJson.mockResolvedValue({ events: true });
    await expect(service.listPublicEnabledMap()).resolves.toEqual({ events: true });
    expect(flags.find).not.toHaveBeenCalled();
  });

  it("invalidates cache immediately on toggle", async () => {
    redis.getJson.mockResolvedValue(null);
    flags.findOneBy.mockResolvedValue({ key: "events", enabled: true });
    await service.setEnabled("events", false, "u1");
    expect(redis.del).toHaveBeenCalledWith("public:modules", "admin:modules");
    expect(flags.save).toHaveBeenCalledWith(
      expect.objectContaining({ key: "events", enabled: false, updatedBy: "u1" }),
    );
  });

  it("isEnabled uses the public map", async () => {
    redis.getJson.mockResolvedValue({ events: false, news: true });
    await expect(service.isEnabled("events")).resolves.toBe(false);
    await expect(service.isEnabled("news")).resolves.toBe(true);
  });
});
