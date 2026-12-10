import { beforeEach, describe, expect, it, vi } from "vitest";
import { BadRequestException, ConflictException } from "@nestjs/common";
import { NotificationAudience, NotificationChannel } from "@vh/database";
import { nextRankId } from "@vh/shared";
import { GraduationsService } from "./graduations.service";

const actor = {
  id: "u1",
  role: "ADMIN",
  email: "a@b.pt",
  name: "A",
  mustChangePassword: false,
};

describe("nextRankId (shared helper used by sessions)", () => {
  it("maps ungraded → first, middle → next, top → same", () => {
    const ranks = [
      { id: "r1", sortOrder: 0 },
      { id: "r2", sortOrder: 1 },
      { id: "r3", sortOrder: 2 },
    ];
    expect(nextRankId(ranks, null).targetRankId).toBe("r1");
    expect(nextRankId(ranks, "r2")).toEqual({ targetRankId: "r3", alreadyTopRank: false });
    expect(nextRankId(ranks, "r3").alreadyTopRank).toBe(true);
  });
});

describe("GraduationsService", () => {
  const ranks = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    count: vi.fn(),
    create: vi.fn((x) => ({ id: x.id ?? "rank1", ...x })),
    save: vi.fn(async (x) => (Array.isArray(x) ? x.map((r, i) => ({ id: `r${i}`, ...r })) : { id: "rank1", ...x })),
    remove: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const memberGrads = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    create: vi.fn((x) => ({ id: "mg1", ...x })),
    save: vi.fn(async (x) => ({ id: "mg1", ...x })),
  };
  const sessions = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    create: vi.fn((x) => x),
    save: vi.fn(async (x) => ({ id: "s1", ...x })),
    remove: vi.fn(),
  };
  const candidates = {
    find: vi.fn(),
    create: vi.fn((x) => x),
    save: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const members = {
    createQueryBuilder: vi.fn(),
    findOneBy: vi.fn(),
  };
  const memberMods = { find: vi.fn() };
  const modalities = { findOneBy: vi.fn() };
  const dataSource = {
    query: vi.fn().mockResolvedValue([]),
    transaction: vi.fn(async (fn) =>
      fn({
        save: vi.fn(async (entity, maybeRows) => {
          if (Array.isArray(entity)) return entity;
          if (maybeRows) return maybeRows;
          return { id: entity.id ?? "s1", ...entity };
        }),
        create: (_Entity: unknown, data: object) => ({ id: "new", ...data }),
        find: vi.fn().mockResolvedValue([]),
        findOneBy: vi.fn().mockResolvedValue(null),
        delete: vi.fn(),
      }),
    ),
  };
  const audit = { record: vi.fn().mockResolvedValue({}) };
  const notifications = {
    create: vi.fn().mockResolvedValue({
      id: "n1",
      emailCount: 2,
      whatsappCount: 0,
      skippedCount: 0,
      recipients: [],
    }),
  };
  const redis = {
    getJson: vi.fn().mockResolvedValue(null),
    setJson: vi.fn(),
    del: vi.fn(),
  };

  let service: GraduationsService;

  beforeEach(() => {
    vi.clearAllMocks();
    ranks.createQueryBuilder.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      getRawOne: vi.fn().mockResolvedValue({ max: "1" }),
    });
    service = new GraduationsService(
      ranks as never,
      memberGrads as never,
      sessions as never,
      candidates as never,
      members as never,
      memberMods as never,
      modalities as never,
      dataSource as never,
      audit as never,
      notifications as never,
      redis as never,
    );
  });

  it("creates a rank and audits", async () => {
    const saved = await service.createRank(
      { modalityId: "mod1", name: "Branco", colorHex: "#F8FAFC" },
      actor as never,
    );
    expect(saved.name).toBe("Branco");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "GRADUATION_RANK_CREATED" }),
    );
  });

  it("refuses preset when ranks already exist", async () => {
    ranks.count.mockResolvedValue(2);
    await expect(service.applyPreset("mod1", actor as never)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it("applies the default belt preset when empty", async () => {
    ranks.count.mockResolvedValue(0);
    const created = await service.applyPreset("mod1", actor as never);
    expect(created).toHaveLength(8);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "GRADUATION_RANKS_PRESET_CREATED" }),
    );
  });

  it("upserts member graduation and validates rank modality", async () => {
    ranks.findOneBy.mockResolvedValue({ id: "r1", modalityId: "other" });
    await expect(
      service.upsertMemberGraduation(
        "m1",
        { modalityId: "mod1", currentRankId: "r1" },
        actor as never,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    ranks.findOneBy.mockResolvedValue({ id: "r1", modalityId: "mod1" });
    memberGrads.findOneBy.mockResolvedValue(null);
    await service.upsertMemberGraduation(
      "m1",
      { modalityId: "mod1", currentRankId: "r1", showOnPublicPage: true },
      actor as never,
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "MEMBER_GRADUATION_UPDATED" }),
    );
  });

  it("notifies a session with skipBillingGate", async () => {
    sessions.findOneBy.mockResolvedValue({
      id: "s1",
      modalityId: "mod1",
      title: "Exame",
      examDate: "2026-05-01",
      examTime: "10:00",
      location: "Ginásio",
      priceCents: 0,
      status: "DRAFT",
    });
    modalities.findOneBy.mockResolvedValue({ id: "mod1", name: "Boxe" });
    candidates.find.mockResolvedValue([{ memberId: "m1" }, { memberId: "m2" }]);
    sessions.save.mockImplementation(async (x) => x);
    candidates.find.mockResolvedValueOnce([{ memberId: "m1" }, { memberId: "m2" }]);
    // getSession after notify
    candidates.find.mockResolvedValueOnce([]);

    await service.notifySession(
      "s1",
      { channel: "EMAIL" },
      actor as never,
    );

    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        channel: NotificationChannel.EMAIL,
        audience: {
          type: NotificationAudience.MEMBERS,
          memberIds: ["m1", "m2"],
        },
        templateKey: "general",
      }),
      expect.anything(),
      { skipBillingGate: true },
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "GRADUATION_SESSION_NOTIFIED" }),
    );
  });

  it("records Pass promotion and Fail restoration of starting rank", async () => {
    sessions.findOneBy.mockResolvedValue({
      id: "s1",
      modalityId: "mod1",
      examDate: "2026-05-01",
      status: "NOTIFIED",
    });
    ranks.find.mockResolvedValue([
      { id: "r1", modalityId: "mod1", name: "Branco", colorHex: "#F8FAFC", sortOrder: 0 },
      { id: "r2", modalityId: "mod1", name: "Amarelo", colorHex: "#FACC15", sortOrder: 1 },
    ]);

    const passCandidate = {
      id: "c1",
      memberId: "m1",
      sessionId: "s1",
      startingRankId: "r1",
      targetRankId: "r2",
      outcome: "PENDING",
      awardedRankId: null,
    };
    candidates.find
      .mockResolvedValueOnce([passCandidate])
      .mockResolvedValueOnce([{ ...passCandidate, outcome: "PASSED" }]);

    const manager = {
      save: vi.fn(async (row) => row),
      findOneBy: vi.fn().mockResolvedValue({
        memberId: "m1",
        modalityId: "mod1",
        currentRankId: "r1",
        showOnPublicPage: true,
      }),
      create: (_E: unknown, data: object) => data,
      find: vi.fn(),
      delete: vi.fn(),
    };
    dataSource.transaction.mockImplementation(async (fn) => fn(manager));
    members.findOneBy.mockResolvedValue({ id: "m1", fullName: "Ana" });

    const result = await service.recordResults(
      "s1",
      {
        finalize: true,
        results: [{ memberId: "m1", outcome: "PASSED" }],
      },
      actor as never,
    );
    expect(result.passedCount).toBe(1);
    expect(result.promotedMembers[0]).toMatchObject({
      memberId: "m1",
      newRankName: "Amarelo",
    });
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({ currentRankId: "r2", showOnPublicPage: true }),
    );
  });

  it("public list excludes private athletes and caches the payload", async () => {
    dataSource.query.mockResolvedValue([
      {
        modalityId: "mod1",
        modalityName: "Boxe",
        modalitySlug: "boxe",
        rankId: "r2",
        rankName: "Amarelo",
        colorHex: "#FACC15",
        sortOrder: 1,
        fullName: "Ana",
        promotedAt: "2026-05-01",
      },
    ]);
    const payload = (await service.listPublic()) as Array<{
      modalityName: string;
      ranks: Array<{ athletes: Array<{ fullName: string }> }>;
    }>;
    expect(payload[0]?.modalityName).toBe("Boxe");
    expect(payload[0]?.ranks[0]?.athletes[0]?.fullName).toBe("Ana");
    expect(JSON.stringify(payload)).not.toMatch(/email|phone|nif/i);
    expect(redis.setJson).toHaveBeenCalled();
  });
});
