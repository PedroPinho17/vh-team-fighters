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

  it("getPublic throws when missing", async () => {
    redis.getJson.mockResolvedValue(null);
    contacts.find.mockResolvedValue([]);
    await expect(service.getPublic()).rejects.toBeInstanceOf(NotFoundException);
  });

  it("update invalidates cache", async () => {
    contacts.find.mockResolvedValue([{ id: "c1" }]);
    contacts.save.mockResolvedValue({ id: "c1" });
    await service.update({ phone: "91" } as never);
    expect(redis.del).toHaveBeenCalledWith("public:contact");
  });

  it("getAdmin reads from repository", async () => {
    contacts.find.mockResolvedValue([{ id: "c1" }]);
    await expect(service.getAdmin()).resolves.toEqual({ id: "c1" });
    expect(contacts.find).toHaveBeenCalled();
  });
});
