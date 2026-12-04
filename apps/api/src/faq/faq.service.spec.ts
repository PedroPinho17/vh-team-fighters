import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundException } from "@nestjs/common";
import { FaqService } from "./faq.service";

describe("FaqService", () => {
  const repo = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
  };
  const siteContent = { invalidatePublic: vi.fn() };
  const translations = { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() };
  let service: FaqService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new FaqService(repo as never, siteContent as never, translations as never);
  });

  it("getAdmin returns the item by id", async () => {
    const row = { id: "f1", question: "Q?", published: false };
    repo.findOneBy.mockResolvedValue(row);
    await expect(service.getAdmin("f1")).resolves.toBe(row);
    expect(repo.findOneBy).toHaveBeenCalledWith({ id: "f1" });
  });

  it("getAdmin throws NotFoundException when missing", async () => {
    repo.findOneBy.mockResolvedValue(null);
    await expect(service.getAdmin("x")).rejects.toBeInstanceOf(NotFoundException);
  });
});
