import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundException } from "@nestjs/common";
import { ContactService } from "./contact.service";

describe("ContactService", () => {
  const contacts = {
    find: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  let service: ContactService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ContactService(contacts as never, redis as never);
  });

  it("getPublic returns cache hit", async () => {
    const row = { id: "c1", email: "info@example.com" };
    redis.getJson.mockResolvedValue(row);
    await expect(service.getPublic()).resolves.toEqual(row);
    expect(contacts.find).not.toHaveBeenCalled();
  });

  it("getPublic cache miss returns first row and caches it", async () => {
    redis.getJson.mockResolvedValue(null);
    const row = { id: "c1", phone: "917" };
    contacts.find.mockResolvedValue([row]);
    await expect(service.getPublic()).resolves.toEqual(row);
    expect(contacts.find).toHaveBeenCalledWith({ order: { createdAt: "ASC" }, take: 1 });
    expect(redis.setJson).toHaveBeenCalledWith("public:contact", row, 120);
  });

  it("getPublic throws when not configured", async () => {
    redis.getJson.mockResolvedValue(null);
    contacts.find.mockResolvedValue([]);
    await expect(service.getPublic()).rejects.toBeInstanceOf(NotFoundException);
  });

  it("update invalidates cache", async () => {
    contacts.find.mockResolvedValue([{ id: "c1" }]);
    contacts.save.mockResolvedValue({ id: "c1" });
    await service.update({ email: "x@example.com" } as never);
    expect(redis.del).toHaveBeenCalledWith("public:contact");
  });

  it("PUT keeps fields omitted by the admin form (latitude/longitude) in the response", async () => {
    contacts.find.mockResolvedValue([
      {
        id: "c1",
        address: "Rua A",
        latitude: 41.0,
        longitude: -8.5,
        phone: "917",
        openingHours: [{ day: "MONDAY", open: "07:00", close: "22:00" }],
      },
    ]);
    contacts.save.mockImplementation(async (entity) => entity);
    // apps/web never sends latitude/longitude and omits empty strings.
    const result = await service.update({ phone: "918", address: undefined } as never);
    expect(result).toEqual({
      id: "c1",
      address: "Rua A",
      latitude: 41.0,
      longitude: -8.5,
      phone: "918",
      openingHours: [{ day: "MONDAY", open: "07:00", close: "22:00" }],
    });
    expect(Object.keys(result)).not.toContain("youtubeUrl");
  });

  it("creates the row when none exists", async () => {
    contacts.find.mockResolvedValue([]);
    contacts.save.mockImplementation(async (entity) => ({ id: "c-new", ...entity }));
    const result = await service.update({ phone: "917" } as never);
    expect(contacts.create).toHaveBeenCalledWith({ phone: "917" });
    expect(result).toEqual({ id: "c-new", phone: "917" });
  });

  it("getAdmin reads from repository", async () => {
    contacts.find.mockResolvedValue([{ id: "c1" }]);
    await expect(service.getAdmin()).resolves.toEqual({ id: "c1" });
    expect(contacts.find).toHaveBeenCalledWith({ order: { createdAt: "ASC" }, take: 1 });
  });

  it("getAdmin returns null when not configured", async () => {
    contacts.find.mockResolvedValue([]);
    await expect(service.getAdmin()).resolves.toBeNull();
  });
});
