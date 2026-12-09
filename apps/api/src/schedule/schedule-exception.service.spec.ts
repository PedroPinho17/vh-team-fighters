import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundException } from "@nestjs/common";
import { ScheduleExceptionKind } from "@vh/database";
import {
  EXCEPTION_DATE_ORDER,
  EXCEPTION_RANGE_ORDER,
  EXCEPTION_TIME_ORDER,
  EXCEPTION_TIME_PAIR,
  ScheduleExceptionService,
} from "./schedule-exception.service";

const actor = { id: "u1", role: "ADMIN", email: "a@b.pt", name: "A", mustChangePassword: false };

describe("ScheduleExceptionService", () => {
  const exceptions = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    create: vi.fn((x) => ({ ...x, id: "e1" })),
    save: vi.fn(async (x) => ({ id: "e1", ...x })),
    remove: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const audit = { record: vi.fn() };
  const redis = {
    getJson: vi.fn(),
    setJson: vi.fn(),
    del: vi.fn(),
    client: { keys: vi.fn().mockResolvedValue([]) },
  };
  let service: ScheduleExceptionService;

  beforeEach(() => {
    vi.clearAllMocks();
    redis.client.keys.mockResolvedValue([]);
    service = new ScheduleExceptionService(
      exceptions as never,
      audit as never,
      redis as never,
    );
  });

  it("listAdmin orders by startDate ASC", async () => {
    exceptions.find.mockResolvedValue([{ id: "e1" }]);
    await expect(service.listAdmin()).resolves.toEqual([{ id: "e1" }]);
    expect(exceptions.find).toHaveBeenCalledWith({
      order: { startDate: "ASC", endDate: "ASC" },
    });
  });

  it("listPublic returns cache hit", async () => {
    redis.getJson.mockResolvedValue([{ id: "cached" }]);
    await expect(service.listPublic("2026-04-20", "2026-04-26")).resolves.toEqual([
      { id: "cached" },
    ]);
    expect(exceptions.createQueryBuilder).not.toHaveBeenCalled();
  });

  it("listPublic filters published overlapping range and caches", async () => {
    redis.getJson.mockResolvedValue(null);
    const qb = {
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      addOrderBy: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue([{ id: "e1", published: true }]),
    };
    exceptions.createQueryBuilder.mockReturnValue(qb);
    const rows = await service.listPublic("2026-04-20", "2026-05-20");
    expect(rows).toEqual([{ id: "e1", published: true }]);
    expect(qb.where).toHaveBeenCalledWith("e.published = true");
    expect(qb.andWhere).toHaveBeenCalledWith("e.startDate <= :to", { to: "2026-05-20" });
    expect(qb.andWhere).toHaveBeenCalledWith("e.endDate >= :from", { from: "2026-04-20" });
    expect(redis.setJson).toHaveBeenCalledWith(
      "public:schedule-exceptions:2026-04-20:2026-05-20",
      rows,
      120,
    );
  });

  it("listPublic rejects inverted range", async () => {
    await expect(service.listPublic("2026-05-01", "2026-04-01")).rejects.toThrow(
      EXCEPTION_RANGE_ORDER,
    );
  });

  it("create defaults endDate to startDate and audits", async () => {
    const saved = await service.create(
      {
        startDate: "2026-04-25",
        kind: ScheduleExceptionKind.CLOSED,
        title: "Feriado — 25 de Abril",
      } as never,
      actor as never,
    );
    expect(exceptions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        startDate: "2026-04-25",
        endDate: "2026-04-25",
        kind: ScheduleExceptionKind.CLOSED,
        specialStartTime: null,
        specialEndTime: null,
        published: true,
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "SCHEDULE_EXCEPTION_CREATED",
        entityType: "ScheduleException",
        actorUserId: "u1",
      }),
    );
    expect(saved.id).toBe("e1");
  });

  it("create rejects endDate before startDate", async () => {
    await expect(
      service.create(
        {
          startDate: "2026-04-26",
          endDate: "2026-04-25",
          kind: ScheduleExceptionKind.CLOSED,
          title: "X",
        } as never,
        actor as never,
      ),
    ).rejects.toThrow(EXCEPTION_DATE_ORDER);
  });

  it("create rejects SPECIAL_HOURS with only one time", async () => {
    await expect(
      service.create(
        {
          startDate: "2026-12-24",
          kind: ScheduleExceptionKind.SPECIAL_HOURS,
          title: "Véspera",
          specialStartTime: "10:00",
        } as never,
        actor as never,
      ),
    ).rejects.toThrow(EXCEPTION_TIME_PAIR);
  });

  it("create rejects SPECIAL_HOURS with end <= start", async () => {
    await expect(
      service.create(
        {
          startDate: "2026-12-24",
          kind: ScheduleExceptionKind.SPECIAL_HOURS,
          title: "Véspera",
          specialStartTime: "18:00",
          specialEndTime: "18:00",
        } as never,
        actor as never,
      ),
    ).rejects.toThrow(EXCEPTION_TIME_ORDER);
  });

  it("create SPECIAL_HOURS with times succeeds", async () => {
    await service.create(
      {
        startDate: "2026-12-24",
        kind: ScheduleExceptionKind.SPECIAL_HOURS,
        title: "Véspera de Natal",
        specialStartTime: "10:00",
        specialEndTime: "14:00",
        published: true,
      } as never,
      actor as never,
    );
    expect(exceptions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: ScheduleExceptionKind.SPECIAL_HOURS,
        specialStartTime: "10:00",
        specialEndTime: "14:00",
      }),
    );
  });

  it("update clears times when switching to CLOSED", async () => {
    exceptions.findOneBy.mockResolvedValue({
      id: "e1",
      kind: ScheduleExceptionKind.SPECIAL_HOURS,
      specialStartTime: "10:00",
      specialEndTime: "14:00",
      startDate: "2026-12-24",
      endDate: "2026-12-24",
      title: "X",
      note: null,
      published: true,
    });
    await service.update(
      "e1",
      {
        startDate: "2026-12-24",
        kind: ScheduleExceptionKind.CLOSED,
        title: "Encerrado",
      } as never,
      actor as never,
    );
    expect(exceptions.save).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: ScheduleExceptionKind.CLOSED,
        specialStartTime: null,
        specialEndTime: null,
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "SCHEDULE_EXCEPTION_UPDATED" }),
    );
  });

  it("update 404s when missing", async () => {
    exceptions.findOneBy.mockResolvedValue(null);
    await expect(
      service.update(
        "missing",
        {
          startDate: "2026-01-01",
          kind: ScheduleExceptionKind.CLOSED,
          title: "X",
        } as never,
        actor as never,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("remove audits and invalidates cache keys", async () => {
    exceptions.findOneBy.mockResolvedValue({
      id: "e1",
      title: "Feriado",
      startDate: "2026-04-25",
      endDate: "2026-04-25",
    });
    redis.client.keys.mockResolvedValue(["public:schedule-exceptions:a:b"]);
    await expect(service.remove("e1", actor as never)).resolves.toEqual({ ok: true });
    expect(exceptions.remove).toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "SCHEDULE_EXCEPTION_DELETED", entityId: "e1" }),
    );
    expect(redis.del).toHaveBeenCalledWith("public:schedule-exceptions:a:b");
  });

  it("get throws NotFoundException", async () => {
    exceptions.findOneBy.mockResolvedValue(null);
    await expect(service.get("x")).rejects.toBeInstanceOf(NotFoundException);
  });
});
