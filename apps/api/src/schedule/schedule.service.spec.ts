import { beforeEach, describe, expect, it, vi } from "vitest";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { WeekDay } from "@vh/database";
import {
  SLOT_FREE_TEXT_REQUIRED,
  SLOT_MODALITY_INVALID,
  SLOT_TIME_ORDER,
  ScheduleService,
  timesOverlap,
  uniqueWeekDays,
} from "./schedule.service";

function mockModalityQuery(
  raw: Array<{ slotId: string; id: string; name: string; slug: string }> = [],
) {
  return {
    innerJoin: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    addSelect: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    addOrderBy: vi.fn().mockReturnThis(),
    getRawMany: vi.fn().mockResolvedValue(raw),
  };
}

describe("timesOverlap", () => {
  it("detects overlapping ranges", () => {
    expect(timesOverlap("18:00", "19:30", "19:00", "20:00")).toBe(true);
    expect(timesOverlap("18:00", "19:00", "19:00", "20:00")).toBe(false);
    expect(timesOverlap("10:00", "11:00", "12:00", "13:00")).toBe(false);
  });
});

describe("uniqueWeekDays", () => {
  it("deduplicates weekdays", () => {
    expect(uniqueWeekDays([WeekDay.MONDAY, WeekDay.MONDAY, WeekDay.FRIDAY])).toEqual([
      WeekDay.MONDAY,
      WeekDay.FRIDAY,
    ]);
  });
});

describe("ScheduleService", () => {
  const slots = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => ({ ...x, id: x.id ?? "s1" })),
    remove: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const slotModalities = {
    createQueryBuilder: vi.fn(),
    delete: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
  };
  const modalities = { find: vi.fn(), findOneBy: vi.fn() };
  const dataSource = {
    transaction: vi.fn(async (cb: (manager: { withRepository: (r: unknown) => unknown }) => unknown) =>
      cb({ withRepository: (repo: unknown) => repo }),
    ),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  let service: ScheduleService;

  beforeEach(() => {
    vi.clearAllMocks();
    slots.createQueryBuilder.mockReturnValue({
      select: vi.fn().mockReturnValue({ getRawOne: vi.fn().mockResolvedValue({ max: null }) }),
    });
    slotModalities.createQueryBuilder.mockReturnValue(mockModalityQuery());
    slotModalities.delete.mockResolvedValue({});
    slotModalities.save.mockResolvedValue([]);
    modalities.find.mockResolvedValue([]);
    service = new ScheduleService(
      slots as never,
      slotModalities as never,
      modalities as never,
      dataSource as never,
      redis as never,
    );
  });

  it("listPublic returns cache hit without querying", async () => {
    redis.getJson.mockResolvedValue([{ id: "s1" }]);
    await expect(service.listPublic()).resolves.toEqual([{ id: "s1" }]);
    expect(slots.find).not.toHaveBeenCalled();
  });

  it("listPublic loads published rows, enriches modalities, caches", async () => {
    redis.getJson.mockResolvedValue(null);
    slots.find.mockResolvedValue([
      { id: "s1", modality: "Stale", modalityId: "m1", published: true },
    ]);
    slotModalities.createQueryBuilder.mockReturnValue(
      mockModalityQuery([{ slotId: "s1", id: "m1", name: "Boxe", slug: "boxe" }]),
    );
    const result = await service.listPublic();
    expect(slots.find).toHaveBeenCalledWith({
      where: { published: true },
      order: { sortOrder: "ASC", startTime: "ASC" },
    });
    expect(result[0]).toMatchObject({
      id: "s1",
      modality: "Boxe",
      modalityIds: ["m1"],
      modalities: [{ id: "m1", name: "Boxe", slug: "boxe" }],
    });
    expect(redis.setJson).toHaveBeenCalledWith("public:schedule", result, 120);
  });

  it("listAdmin adds overlap warnings for shared modalities", async () => {
    slots.find.mockResolvedValue([
      {
        id: "a",
        day: "MONDAY",
        startTime: "18:00",
        endTime: "19:30",
        modality: "Boxe",
        modalityId: "m1",
      },
      {
        id: "b",
        day: "MONDAY",
        startTime: "19:00",
        endTime: "20:00",
        modality: "Boxe",
        modalityId: "m1",
      },
    ]);
    slotModalities.createQueryBuilder.mockReturnValue(
      mockModalityQuery([
        { slotId: "a", id: "m1", name: "Boxe", slug: "boxe" },
        { slotId: "b", id: "m1", name: "Boxe", slug: "boxe" },
      ]),
    );
    const rows = await service.listAdmin();
    expect(rows[0].overlapWarnings?.[0]).toMatch(/Sobreposição/);
    expect(rows[1].overlapWarnings?.[0]).toMatch(/Sobreposição/);
  });

  it("create requires free text when no modalities", async () => {
    await expect(
      service.create({
        day: "MONDAY",
        startTime: "19:00",
        endTime: "20:30",
        modalityIds: [],
        modality: "",
      } as never),
    ).rejects.toThrow(SLOT_FREE_TEXT_REQUIRED);
  });

  it("create rejects end before start", async () => {
    await expect(
      service.create({
        day: "MONDAY",
        startTime: "20:00",
        endTime: "19:00",
        modality: "Treino livre",
      } as never),
    ).rejects.toThrow(SLOT_TIME_ORDER);
  });

  it("create with modalities syncs join and sets label", async () => {
    modalities.find.mockResolvedValue([
      { id: "m1", name: "Boxe", slug: "boxe", order: 1 },
      { id: "m2", name: "Kick", slug: "kick", order: 2 },
    ]);
    slots.save.mockImplementation(async (x) => ({ ...x, id: "s1" }));
    slots.findOneBy.mockResolvedValue({
      id: "s1",
      modality: "Boxe e Kick",
      modalityId: "m1",
    });
    slotModalities.createQueryBuilder.mockReturnValue(
      mockModalityQuery([
        { slotId: "s1", id: "m1", name: "Boxe", slug: "boxe" },
        { slotId: "s1", id: "m2", name: "Kick", slug: "kick" },
      ]),
    );
    await service.create({
      day: "MONDAY",
      startTime: "19:00",
      endTime: "20:30",
      modalityIds: ["m1", "m2"],
    } as never);
    expect(slotModalities.delete).toHaveBeenCalledWith({ slotId: "s1" });
    expect(slotModalities.save).toHaveBeenCalled();
    expect(redis.del).toHaveBeenCalledWith("public:schedule");
  });

  it("create rejects unknown modality ids", async () => {
    modalities.find.mockResolvedValue([{ id: "m1", name: "Boxe", slug: "boxe", order: 1 }]);
    await expect(
      service.create({
        day: "MONDAY",
        startTime: "19:00",
        endTime: "20:30",
        modalityIds: ["m1", "ghost"],
      } as never),
    ).rejects.toThrow(SLOT_MODALITY_INVALID);
  });

  it("createBulk inserts one row per day in a transaction", async () => {
    modalities.find.mockResolvedValue([{ id: "m1", name: "Boxe", slug: "boxe", order: 1 }]);
    let n = 0;
    slots.save.mockImplementation(async (x) => ({ ...x, id: `s${++n}` }));
    slots.find.mockResolvedValue([
      { id: "s1", day: "MONDAY", modality: "Boxe", modalityId: "m1" },
      { id: "s2", day: "WEDNESDAY", modality: "Boxe", modalityId: "m1" },
    ]);
    slotModalities.createQueryBuilder.mockReturnValue(
      mockModalityQuery([
        { slotId: "s1", id: "m1", name: "Boxe", slug: "boxe" },
        { slotId: "s2", id: "m1", name: "Boxe", slug: "boxe" },
      ]),
    );
    const out = await service.createBulk({
      days: ["MONDAY", "WEDNESDAY", "MONDAY"],
      startTime: "19:00",
      endTime: "20:30",
      modalityIds: ["m1"],
    } as never);
    expect(dataSource.transaction).toHaveBeenCalled();
    expect(slots.save).toHaveBeenCalledTimes(2);
    expect(out).toHaveLength(2);
  });

  it("get throws when missing", async () => {
    slots.findOneBy.mockResolvedValue(null);
    await expect(service.get("x")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("getAdmin loads a slot like get", async () => {
    slots.findOneBy.mockResolvedValue({ id: "s1", modality: "Boxe", modalityId: "m1" });
    slotModalities.createQueryBuilder.mockReturnValue(mockModalityQuery());
    await expect(service.getAdmin("s1")).resolves.toMatchObject({ id: "s1", modality: "Boxe" });
  });

  it("update persists changes in a transaction", async () => {
    slots.findOneBy
      .mockResolvedValueOnce({ id: "s1", day: "MONDAY", modality: "Old", modalityId: null })
      .mockResolvedValueOnce({ id: "s1", modality: "Treino livre", modalityId: null });
    slots.save.mockImplementation(async (x) => x);
    slotModalities.createQueryBuilder.mockReturnValue(mockModalityQuery());
    await service.update("s1", {
      day: "MONDAY",
      startTime: "18:00",
      endTime: "19:00",
      modality: "Treino livre",
    } as never);
    expect(dataSource.transaction).toHaveBeenCalled();
    expect(redis.del).toHaveBeenCalledWith("public:schedule");
  });

  it("remove invalidates cache", async () => {
    slots.findOneBy.mockResolvedValue({ id: "s1" });
    slots.remove.mockResolvedValue({});
    await service.remove("s1");
    expect(redis.del).toHaveBeenCalledWith("public:schedule");
  });

  it("remove throws NotFound for unknown id", async () => {
    slots.findOneBy.mockResolvedValue(null);
    await expect(service.remove("x")).rejects.toBeInstanceOf(NotFoundException);
  });
});
