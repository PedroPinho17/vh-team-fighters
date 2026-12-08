import { beforeEach, describe, expect, it, vi } from "vitest";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { ScheduleService } from "./schedule.service";

describe("ScheduleService", () => {
  const slots = {
    find: vi.fn(),
    findOne: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  const modalities = { findOneBy: vi.fn(), createQueryBuilder: vi.fn() };
  let service: ScheduleService;

  beforeEach(() => {
    vi.clearAllMocks();
    modalities.findOneBy.mockResolvedValue(null);
    slots.createQueryBuilder.mockReturnValue({
      select: vi.fn().mockReturnValue({ getRawOne: vi.fn().mockResolvedValue({ max: null }) }),
    });
    service = new ScheduleService(slots as never, redis as never, modalities as never);
  });

  it("listPublic caches on miss with resolved modality names", async () => {
    redis.getJson.mockResolvedValue(null);
    slots.find.mockResolvedValue([
      {
        id: "linked",
        modality: "Stale text",
        modalityId: "m1",
        modalityRef: { id: "m1", name: "Kickboxing" },
        published: true,
      },
      {
        id: "orphan",
        modality: "Sparring / Técnica",
        modalityId: null,
        modalityRef: null,
        published: true,
      },
    ]);
    const result = await service.listPublic();
    expect(slots.find).toHaveBeenCalledWith({
      where: { published: true },
      order: { sortOrder: "ASC", startTime: "ASC" },
      relations: ["modalityRef"],
    });
    expect(result).toEqual([
      {
        id: "linked",
        modality: "Kickboxing",
        modalityId: "m1",
        published: true,
      },
      {
        id: "orphan",
        modality: "Sparring / Técnica",
        modalityId: null,
        published: true,
      },
    ]);
    expect(redis.setJson).toHaveBeenCalledWith("public:schedule", result, 120);
  });

  it("listPublic returns cache hit without querying", async () => {
    redis.getJson.mockResolvedValue([{ id: "s1" }]);
    await expect(service.listPublic()).resolves.toEqual([{ id: "s1" }]);
    expect(slots.find).not.toHaveBeenCalled();
  });

  it("get resolves modality from relation and throws when missing", async () => {
    slots.findOne.mockResolvedValue(null);
    await expect(service.get("x")).rejects.toBeInstanceOf(NotFoundException);

    slots.findOne.mockResolvedValue({
      id: "s1",
      modality: "Old",
      modalityId: "m1",
      modalityRef: { id: "m1", name: "Boxe" },
    });
    await expect(service.get("s1")).resolves.toEqual({
      id: "s1",
      modality: "Boxe",
      modalityId: "m1",
    });
    expect(slots.findOne).toHaveBeenCalledWith({
      where: { id: "s1" },
      relations: ["modalityRef"],
    });
  });

  it("getAdmin returns the presented slot and throws NotFoundException when missing", async () => {
    slots.findOne.mockResolvedValueOnce({
      id: "s1",
      modality: "Stale",
      modalityRef: { id: "m1", name: "Boxe" },
    });
    await expect(service.getAdmin("s1")).resolves.toEqual({ id: "s1", modality: "Boxe" });
    slots.findOne.mockResolvedValueOnce(null);
    await expect(service.getAdmin("x")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("create invalidates cache", async () => {
    slots.save.mockResolvedValue({ id: "s1", modality: "Kickboxing" });
    await service.create({ day: "MONDAY" } as never);
    expect(redis.del).toHaveBeenCalledWith("public:schedule");
  });

  it("create with modalityId copies catalogue name", async () => {
    modalities.findOneBy.mockResolvedValue({ id: "m1", name: "Kickboxing" });
    slots.save.mockImplementation(async (entity) => entity);
    const result = await service.create({
      day: "MONDAY",
      startTime: "19:00",
      endTime: "20:30",
      modality: "ignored",
      modalityId: "m1",
    } as never);
    expect(modalities.findOneBy).toHaveBeenCalledWith({ id: "m1" });
    expect(slots.create).toHaveBeenCalledWith(
      expect.objectContaining({ modality: "Kickboxing", modalityId: "m1" }),
    );
    expect(result.modality).toBe("Kickboxing");
  });

  it("create with unknown modalityId returns 400", async () => {
    modalities.findOneBy.mockResolvedValue(null);
    await expect(
      service.create({
        day: "MONDAY",
        startTime: "19:00",
        endTime: "20:30",
        modality: "X",
        modalityId: "missing",
      } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(slots.save).not.toHaveBeenCalled();
  });

  it("update invalidates cache and keeps omitted fields", async () => {
    slots.findOneBy.mockResolvedValue({ id: "s1", day: "MONDAY", level: "Todos", note: "Trazer luvas" });
    slots.save.mockImplementation(async (entity) => entity);
    const result = await service.update("s1", {
      day: "TUESDAY",
      level: undefined,
      note: undefined,
    } as never);
    expect(result).toEqual({ id: "s1", day: "TUESDAY", level: "Todos", note: "Trazer luvas" });
    expect(redis.del).toHaveBeenCalledWith("public:schedule");
  });

  it("remove invalidates cache", async () => {
    slots.findOneBy.mockResolvedValue({ id: "s1" });
    slots.remove.mockResolvedValue({});
    await expect(service.remove("s1")).resolves.toEqual({ ok: true });
    expect(redis.del).toHaveBeenCalledWith("public:schedule");
  });

  it("listAdmin orders by sortOrder then day and resolves modality", async () => {
    slots.find.mockResolvedValue([
      {
        id: "s1",
        modality: "Stale",
        modalityId: "m1",
        modalityRef: { id: "m1", name: "Boxe" },
      },
    ]);
    await expect(service.listAdmin()).resolves.toEqual([
      { id: "s1", modality: "Boxe", modalityId: "m1" },
    ]);
    expect(slots.find).toHaveBeenCalledWith({
      order: { sortOrder: "ASC", day: "ASC" },
      relations: ["modalityRef"],
    });
  });
});
