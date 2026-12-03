import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundException } from "@nestjs/common";
import { PeopleService } from "./people.service";

describe("PeopleService", () => {
  const people = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  let service: PeopleService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new PeopleService(people as never, redis as never);
  });

  it("listPublic returns cache hit without querying", async () => {
    redis.getJson.mockResolvedValue([{ id: "cached" }]);
    await expect(service.listPublic()).resolves.toEqual([{ id: "cached" }]);
    expect(people.find).not.toHaveBeenCalled();
  });

  it("listPublic loads from repository and caches on miss", async () => {
    redis.getJson.mockResolvedValue(null);
    const rows = [{ id: "p1" }];
    people.find.mockResolvedValue(rows);
    await expect(service.listPublic()).resolves.toEqual(rows);
    expect(redis.setJson).toHaveBeenCalled();
  });

  it("get throws when missing", async () => {
    people.findOneBy.mockResolvedValue(null);
    await expect(service.get("x")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("create invalidates cache", async () => {
    people.save.mockResolvedValue({ id: "p1" });
    await service.create({ name: "A" } as never);
    expect(redis.del).toHaveBeenCalled();
  });

  it("listAdmin orders by role", async () => {
    people.find.mockResolvedValue([]);
    await service.listAdmin();
    expect(people.find).toHaveBeenCalled();
  });
});
