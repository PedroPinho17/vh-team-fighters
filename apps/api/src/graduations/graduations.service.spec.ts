import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { NotificationAudience, NotificationChannel } from "@vh/database";
import { nextRankId } from "@vh/shared";
import { PUBLIC_GRADUATIONS_CACHE_KEY } from "../common/cache-keys";
import { ReorderRanksDto } from "./graduations.dto";
import { GRADUATION_MESSAGES, GraduationsService } from "./graduations.service";

const actor = {
  id: "u1",
  role: "ADMIN",
  email: "a@b.pt",
  name: "A",
  mustChangePassword: false,
};

const MOD = "mod1";
function beltRanks() {
  return [
    { id: "r1", modalityId: MOD, name: "Branco", colorHex: "#F8FAFC", sortOrder: 0 },
    { id: "r2", modalityId: MOD, name: "Amarelo", colorHex: "#FACC15", sortOrder: 1 },
    { id: "r3", modalityId: MOD, name: "Laranja", colorHex: "#FB923C", sortOrder: 2 },
  ];
}

function athletesQueryBuilder(athletes: Array<{ id: string; fullName: string }>) {
  return {
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    getMany: vi.fn().mockResolvedValue(athletes),
  };
}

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
    save: vi.fn(async (x) =>
      Array.isArray(x) ? x.map((r, i) => ({ id: `r${i}`, ...r })) : { id: "rank1", ...x },
    ),
    remove: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const memberGrads = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    count: vi.fn(),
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
    count: vi.fn(),
    create: vi.fn((x) => x),
    save: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const members = {
    createQueryBuilder: vi.fn(),
    findOneBy: vi.fn(),
  };
  const memberMods = { find: vi.fn(), findOneBy: vi.fn() };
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
    memberGrads.count.mockResolvedValue(0);
    candidates.count.mockResolvedValue(0);
    members.findOneBy.mockResolvedValue({ id: "m1", fullName: "Ana" });
    memberMods.findOneBy.mockResolvedValue({ memberId: "m1", modalityId: MOD, endedAt: null });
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

  describe("ranks", () => {
    it("listRanks without modalityId groups by modality", async () => {
      ranks.find.mockResolvedValue([
        { modalityId: "mod1", sortOrder: 0, id: "a" },
        { modalityId: "mod1", sortOrder: 1, id: "b" },
        { modalityId: "mod2", sortOrder: 0, id: "c" },
      ]);
      const grouped = await service.listRanks();
      expect(grouped).toEqual([
        { modalityId: "mod1", ranks: expect.any(Array) },
        { modalityId: "mod2", ranks: expect.any(Array) },
      ]);
      expect((grouped as Array<{ ranks: unknown[] }>)[0]?.ranks).toHaveLength(2);
    });

    it("listRanks with modalityId filters and orders", async () => {
      ranks.find.mockResolvedValue(beltRanks());
      await service.listRanks(MOD);
      expect(ranks.find).toHaveBeenCalledWith({
        where: { modalityId: MOD },
        order: { sortOrder: "ASC", name: "ASC" },
      });
    });

    it("creates a rank, auto sortOrder, and audits", async () => {
      const saved = await service.createRank(
        { modalityId: MOD, name: "  Branco ", colorHex: "#f8fafc" },
        actor as never,
      );
      expect(saved.name).toBe("Branco");
      expect(saved.colorHex).toBe("#F8FAFC");
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: "GRADUATION_RANK_CREATED" }),
      );
      expect(redis.del).toHaveBeenCalled();
    });

    it("creates a rank with explicit sortOrder", async () => {
      await service.createRank(
        { modalityId: MOD, name: "X", colorHex: "#112233", sortOrder: 5 },
        actor as never,
      );
      expect(ranks.save).toHaveBeenCalledWith(
        expect.objectContaining({ sortOrder: 5 }),
      );
    });

    it("defaults sortOrder to 0 when the scale is empty", async () => {
      ranks.createQueryBuilder.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        getRawOne: vi.fn().mockResolvedValue(undefined),
      });
      await service.createRank(
        { modalityId: MOD, name: "Novo", colorHex: "#112233" },
        actor as never,
      );
      expect(ranks.save).toHaveBeenCalledWith(expect.objectContaining({ sortOrder: 0 }));
    });

    it("rejects invalid rank color on create", async () => {
      await expect(
        service.createRank({ modalityId: MOD, name: "X", colorHex: "red" }, actor as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("refuses preset when ranks already exist", async () => {
      ranks.count.mockResolvedValue(2);
      await expect(service.applyPreset(MOD, actor as never)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it("applies the default belt preset when empty", async () => {
      ranks.count.mockResolvedValue(0);
      const created = await service.applyPreset(MOD, actor as never);
      expect(created).toHaveLength(8);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: "GRADUATION_RANKS_PRESET_CREATED" }),
      );
    });

    it("updates a rank and rejects invalid color", async () => {
      ranks.findOneBy.mockResolvedValue({ ...beltRanks()[0]! });
      const updated = await service.updateRank("r1", { name: " Branco kid " }, actor as never);
      expect(updated.name).toBe("Branco kid");

      const colored = await service.updateRank(
        "r1",
        { colorHex: "#aabbcc", sortOrder: 9 },
        actor as never,
      );
      expect(colored.colorHex).toBe("#AABBCC");

      await expect(
        service.updateRank("r1", { colorHex: "#GGGGGG" }, actor as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("updateRank throws when rank missing", async () => {
      ranks.findOneBy.mockResolvedValue(null);
      await expect(service.updateRank("x", { name: "Y" }, actor as never)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it("reorders ranks in a transaction", async () => {
      const rows = beltRanks();
      ranks.find.mockResolvedValueOnce(rows).mockResolvedValueOnce(rows);
      await service.reorderRanks(
        { modalityId: MOD, orderedIds: ["r3", "r1", "r2"] },
        actor as never,
      );
      expect(dataSource.transaction).toHaveBeenCalled();
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ metadata: { reordered: 3 } }),
      );
    });

    it("reorder rejects incomplete id list", async () => {
      ranks.find.mockResolvedValue(beltRanks());
      await expect(
        service.reorderRanks({ modalityId: MOD, orderedIds: ["r1"] }, actor as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("reorder rejects unknown id in list", async () => {
      ranks.find.mockResolvedValue(beltRanks());
      dataSource.transaction.mockImplementationOnce(async (fn) => {
        const manager = {
          save: vi.fn(),
        };
        await fn(manager);
      });
      await expect(
        service.reorderRanks(
          { modalityId: MOD, orderedIds: ["r1", "r2", "bad"] },
          actor as never,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("deletes a rank", async () => {
      ranks.findOneBy.mockResolvedValue(beltRanks()[0]);
      await expect(service.deleteRank("r1", actor as never)).resolves.toEqual({ ok: true });
      expect(ranks.remove).toHaveBeenCalled();
    });

    it("refuses to delete a rank still referenced by athletes or sessions", async () => {
      ranks.findOneBy.mockResolvedValue(beltRanks()[0]);
      memberGrads.count.mockResolvedValue(1);
      await expect(service.deleteRank("r1", actor as never)).rejects.toThrow(
        GRADUATION_MESSAGES.rankInUse,
      );
      expect(ranks.remove).not.toHaveBeenCalled();

      memberGrads.count.mockResolvedValue(0);
      candidates.count.mockResolvedValueOnce(0).mockResolvedValueOnce(1).mockResolvedValueOnce(0);
      await expect(service.deleteRank("r1", actor as never)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it("rejects duplicate ids in reorderRanks DTO", async () => {
      const dto = plainToInstance(ReorderRanksDto, {
        modalityId: MOD,
        orderedIds: ["r1", "r1", "r2"],
      });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === "orderedIds")).toBe(true);
    });
  });

  describe("members", () => {
    it("listMembers requires modalityId", async () => {
      await expect(service.listMembers("")).rejects.toBeInstanceOf(BadRequestException);
    });

    it("listMembers returns empty when no enrollments", async () => {
      ranks.find.mockResolvedValue(beltRanks());
      memberMods.find.mockResolvedValue([]);
      await expect(service.listMembers(MOD)).resolves.toEqual([]);
    });

    it("listMembers filters by search, rank none, and specific rank", async () => {
      ranks.find.mockResolvedValue(beltRanks());
      memberMods.find.mockResolvedValue([{ memberId: "m1" }, { memberId: "m2" }, { memberId: "m3" }]);
      const qb = athletesQueryBuilder([
        { id: "m1", fullName: "Ana Silva" },
        { id: "m2", fullName: "Bruno Costa" },
        { id: "m3", fullName: "Carlos" },
      ]);
      members.createQueryBuilder.mockReturnValue(qb);
      memberGrads.find.mockResolvedValue([
        { memberId: "m1", currentRankId: "r1", showOnPublicPage: true, promotedAt: "2026-01-01", notes: "ok" },
        { memberId: "m2", currentRankId: null, showOnPublicPage: false, promotedAt: null, notes: null },
        { memberId: "m3", currentRankId: "r2", showOnPublicPage: false, promotedAt: null, notes: null },
      ]);
      dataSource.query.mockResolvedValue([{ memberId: "m1", count: 2 }]);

      const all = await service.listMembers(MOD);
      expect(all).toHaveLength(3);
      expect((all as Array<{ passedSessionsCount: number }>)[0]?.passedSessionsCount).toBe(2);

      await service.listMembers(MOD, "ana");
      expect(qb.andWhere).toHaveBeenCalledWith("m.fullName ILIKE :q", { q: "%ana%" });

      const noneOnly = await service.listMembers(MOD, undefined, "none");
      expect(noneOnly).toHaveLength(1);
      expect((noneOnly as Array<{ memberId: string }>)[0]?.memberId).toBe("m2");

      const r1Only = await service.listMembers(MOD, undefined, "r1");
      expect(r1Only).toHaveLength(1);
      expect((r1Only as Array<{ nextRank: { id: string } | null }>)[0]?.nextRank?.id).toBe("r2");
    });

    it("upserts member graduation: validate modality, create and update", async () => {
      ranks.findOneBy.mockResolvedValue({ id: "r1", modalityId: "other" });
      await expect(
        service.upsertMemberGraduation("m1", { modalityId: MOD, currentRankId: "r1" }, actor as never),
      ).rejects.toBeInstanceOf(BadRequestException);

      ranks.findOneBy.mockResolvedValue({ id: "r1", modalityId: MOD });
      memberGrads.findOneBy.mockResolvedValue(null);
      // Public without the recorded consent: refused.
      await expect(
        service.upsertMemberGraduation(
          "m1",
          { modalityId: MOD, currentRankId: "r1", showOnPublicPage: true },
          actor as never,
        ),
      ).rejects.toThrow(GRADUATION_MESSAGES.publicationConsentMissing);
      expect(memberGrads.create).not.toHaveBeenCalled();

      members.findOneBy.mockResolvedValue({
        id: "m1",
        fullName: "Ana",
        publicationConsentAt: new Date("2026-01-01T00:00:00Z"),
      });
      await service.upsertMemberGraduation(
        "m1",
        { modalityId: MOD, currentRankId: "r1", showOnPublicPage: true },
        actor as never,
      );
      expect(memberGrads.create).toHaveBeenCalled();

      memberGrads.findOneBy.mockResolvedValue({
        id: "mg1",
        memberId: "m1",
        modalityId: MOD,
        currentRankId: "r1",
        notes: "old",
      });
      await service.upsertMemberGraduation(
        "m1",
        { modalityId: MOD, currentRankId: "r2", notes: "new", promotedAt: "2026-02-01" },
        actor as never,
      );
      expect(memberGrads.save).toHaveBeenCalledWith(
        expect.objectContaining({ currentRankId: "r2", notes: "new" }),
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: "MEMBER_GRADUATION_UPDATED" }),
      );
    });

    it("upsert rejects missing member and inactive enrollment", async () => {
      members.findOneBy.mockResolvedValue(null);
      await expect(
        service.upsertMemberGraduation("missing", { modalityId: MOD, currentRankId: null }, actor as never),
      ).rejects.toThrow(GRADUATION_MESSAGES.memberNotFound);

      members.findOneBy.mockResolvedValue({ id: "m1", fullName: "Ana" });
      memberMods.findOneBy.mockResolvedValue(null);
      await expect(
        service.upsertMemberGraduation("m1", { modalityId: MOD, currentRankId: null }, actor as never),
      ).rejects.toThrow(GRADUATION_MESSAGES.memberNotEnrolled);
    });

    it("memberHistory maps candidate rows", async () => {
      candidates.createQueryBuilder.mockReturnValue({
        innerJoinAndSelect: vi.fn().mockReturnThis(),
        leftJoinAndSelect: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        addOrderBy: vi.fn().mockReturnThis(),
        getMany: vi.fn().mockResolvedValue([
          {
            sessionId: "s1",
            session: { title: "Exame", examDate: "2026-05-01" },
            outcome: "PASSED",
            startingRank: { id: "r1", name: "Branco", colorHex: "#fff" },
            targetRank: { id: "r2", name: "Amarelo", colorHex: "#ff0" },
            awardedRank: { id: "r2", name: "Amarelo", colorHex: "#ff0" },
            notes: "ok",
            decidedAt: new Date("2026-05-02"),
          },
        ]),
      });
      const history = await service.memberHistory("m1", MOD);
      expect(history[0]).toMatchObject({
        sessionTitle: "Exame",
        outcome: "PASSED",
        startingRank: { id: "r1" },
      });
    });
  });

  describe("sessions", () => {
    it("listSessions returns [] when there are no sessions", async () => {
      sessions.find.mockResolvedValue([]);
      await expect(service.listSessions(MOD)).resolves.toEqual([]);
    });

    it("listSessions attaches candidate counts", async () => {
      sessions.find.mockResolvedValue([{ id: "s1", modalityId: MOD, examDate: "2026-05-01" }]);
      dataSource.query.mockResolvedValue([
        {
          sessionId: "s1",
          total: 4,
          passed: 1,
          failed: 1,
          absent: 1,
          pending: 1,
        },
      ]);
      const rows = await service.listSessions();
      expect(rows[0]?.candidateCounts).toEqual({
        total: 4,
        passed: 1,
        failed: 1,
        absent: 1,
        pending: 1,
      });
    });

    it("getSession maps candidates", async () => {
      sessions.findOneBy.mockResolvedValue({
        id: "s1",
        modalityId: MOD,
        title: "Exame",
        status: "DRAFT",
      });
      candidates.find.mockResolvedValue([
        {
          id: "c1",
          memberId: "m1",
          member: { fullName: "Ana" },
          startingRank: beltRanks()[0],
          targetRank: beltRanks()[1],
          awardedRank: null,
          outcome: "PENDING",
          notes: null,
          decidedAt: null,
        },
      ]);
      const detail = await service.getSession("s1");
      expect(detail.candidates[0]?.memberName).toBe("Ana");
    });

    it("createSession assigns next rank for ungraded, middle, and top athletes", async () => {
      ranks.find.mockResolvedValue(beltRanks());
      members.createQueryBuilder.mockReturnValue(
        athletesQueryBuilder([
          { id: "m1", fullName: "Ungraded" },
          { id: "m2", fullName: "Middle" },
          { id: "m3", fullName: "Top" },
        ]),
      );
      memberGrads.find.mockResolvedValue([
        { memberId: "m2", currentRankId: "r1" },
        { memberId: "m3", currentRankId: "r3" },
      ]);

      const createdCandidates: Array<{ startingRankId: string | null; targetRankId: string | null }> =
        [];
      dataSource.transaction.mockImplementation(async (fn) => {
        const manager = {
          save: vi.fn(async (entity) => {
            if (Array.isArray(entity)) return entity;
            if ("title" in entity && "modalityId" in entity) {
              return { ...entity, id: "s-new" };
            }
            return entity;
          }),
          create: vi.fn((_E, data: Record<string, unknown>) => {
            if (typeof data.memberId === "string") {
              createdCandidates.push({
                startingRankId: (data.startingRankId as string | null | undefined) ?? null,
                targetRankId: (data.targetRankId as string | null | undefined) ?? null,
              });
            }
            return { id: "c-new", ...data };
          }),
          find: vi.fn(),
          findOneBy: vi.fn(),
          delete: vi.fn(),
        };
        return fn(manager);
      });

      sessions.findOneBy.mockResolvedValue({ id: "s-new", modalityId: MOD, status: "DRAFT" });
      candidates.find.mockResolvedValue([]);

      await service.createSession(
        {
          modalityId: MOD,
          title: " Exame ",
          examDate: "2026-05-01",
          memberIds: ["m1", "m2", "m3"],
        },
        actor as never,
      );

      expect(createdCandidates).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ startingRankId: null, targetRankId: "r1" }),
          expect.objectContaining({ startingRankId: "r1", targetRankId: "r2" }),
          expect.objectContaining({ startingRankId: "r3", targetRankId: "r3" }),
        ]),
      );
    });

    it("createSession rejects empty athlete selection", async () => {
      ranks.find.mockResolvedValue(beltRanks());
      members.createQueryBuilder.mockReturnValue(athletesQueryBuilder([]));
      await expect(
        service.createSession(
          { modalityId: MOD, title: "X", examDate: "2026-05-01", memberIds: ["m1"] },
          actor as never,
        ),
      ).rejects.toThrow(GRADUATION_MESSAGES.emptyMembers);
    });

    it("updateSession patches fields and replaces candidates", async () => {
      sessions.findOneBy.mockResolvedValue({
        id: "s1",
        modalityId: MOD,
        title: "Old",
        status: "NOTIFIED",
        examDate: "2026-05-01",
      });
      dataSource.transaction.mockImplementation(async (fn) => {
        const manager = {
          save: vi.fn(async (x) => x),
          create: vi.fn((_E, data) => data),
          find: vi.fn().mockResolvedValue(beltRanks()),
          findOneBy: vi.fn(),
          delete: vi.fn(),
        };
        return fn(manager);
      });
      members.createQueryBuilder.mockReturnValue(
        athletesQueryBuilder([{ id: "m1", fullName: "Ana" }]),
      );
      candidates.find.mockResolvedValue([]);

      await service.updateSession(
        "s1",
        {
          title: " Novo ",
          memberIds: ["m1"],
          location: "  Ginásio ",
          examTime: "",
        },
        actor as never,
      );
      expect(dataSource.transaction).toHaveBeenCalled();
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: "GRADUATION_SESSION_UPDATED" }),
      );
    });

    it("updateSession without memberIds only patches session fields", async () => {
      sessions.findOneBy.mockResolvedValue({
        id: "s1",
        modalityId: MOD,
        status: "DRAFT",
        title: "Old",
      });
      const manager = {
        save: vi.fn(async (x) => x),
        create: vi.fn(),
        find: vi.fn(),
        findOneBy: vi.fn(),
        delete: vi.fn(),
      };
      dataSource.transaction.mockImplementation(async (fn) => fn(manager));
      candidates.find.mockResolvedValue([]);
      await service.updateSession("s1", { title: "Novo" }, actor as never);
      expect(manager.delete).not.toHaveBeenCalled();
    });

    it("updateSession rejects completed sessions", async () => {
      sessions.findOneBy.mockResolvedValue({ id: "s1", status: "COMPLETED", modalityId: MOD });
      await expect(
        service.updateSession("s1", { title: "X" }, actor as never),
      ).rejects.toThrow(GRADUATION_MESSAGES.completedLocked);
    });

    it("deleteSession allows draft only", async () => {
      sessions.findOneBy.mockResolvedValue({ id: "s1", status: "DRAFT" });
      await expect(service.deleteSession("s1", actor as never)).resolves.toEqual({ ok: true });
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: "GRADUATION_SESSION_DELETED" }),
      );

      sessions.findOneBy.mockResolvedValue({ id: "s1", status: "NOTIFIED" });
      await expect(service.deleteSession("s1", actor as never)).rejects.toThrow(
        GRADUATION_MESSAGES.deleteOnlyDraft,
      );
    });
  });

  describe("notifySession", () => {
    const draftSession = {
      id: "s1",
      modalityId: MOD,
      title: "Exame",
      examDate: "2026-05-01",
      examTime: "10:00",
      location: "Ginásio",
      priceCents: 1500,
      status: "DRAFT",
    };

    it("notifies with skipBillingGate and custom channel", async () => {
      sessions.findOneBy.mockResolvedValue({ ...draftSession });
      modalities.findOneBy.mockResolvedValue({ id: MOD, name: "Boxe" });
      candidates.find
        .mockResolvedValueOnce([{ memberId: "m1" }, { memberId: "m2" }])
        .mockResolvedValueOnce([]);
      sessions.save.mockImplementation(async (x) => x);

      await service.notifySession("s1", { channel: "WHATSAPP" }, actor as never);

      expect(notifications.create).toHaveBeenCalledWith(
        expect.objectContaining({
          channel: NotificationChannel.WHATSAPP,
          audience: {
            type: NotificationAudience.MEMBERS,
            memberIds: ["m1", "m2"],
          },
        }),
        expect.anything(),
        { skipBillingGate: true },
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: "GRADUATION_SESSION_NOTIFIED" }),
      );
    });

    it("defaults channel to EMAIL_AND_WHATSAPP", async () => {
      sessions.findOneBy.mockResolvedValue({
        id: "s1",
        modalityId: MOD,
        examDate: "2026-05-01",
        priceCents: 500,
        status: "NOTIFIED",
      });
      modalities.findOneBy.mockResolvedValue({ id: MOD, name: "Boxe" });
      candidates.find.mockResolvedValueOnce([{ memberId: "m1" }]).mockResolvedValueOnce([]);
      sessions.save.mockImplementation(async (x) => x);
      await service.notifySession("s1", {} as never, actor as never);
      expect(notifications.create).toHaveBeenCalledWith(
        expect.objectContaining({ channel: NotificationChannel.EMAIL_AND_WHATSAPP }),
        expect.anything(),
        { skipBillingGate: true },
      );
    });

    it("rejects notify on completed or empty candidate list", async () => {
      sessions.findOneBy.mockResolvedValue({ ...draftSession, status: "COMPLETED" });
      await expect(service.notifySession("s1", { channel: "EMAIL" }, actor as never)).rejects.toBeInstanceOf(
        BadRequestException,
      );

      sessions.findOneBy.mockResolvedValue({ ...draftSession, status: "DRAFT" });
      candidates.find.mockResolvedValue([]);
      await expect(service.notifySession("s1", { channel: "EMAIL" }, actor as never)).rejects.toThrow(
        GRADUATION_MESSAGES.emptyMembers,
      );
    });
  });

  describe("recordResults", () => {
    const baseSession = {
      id: "s1",
      modalityId: MOD,
      examDate: "2026-05-01",
      status: "NOTIFIED",
    };

    function lockedManager(opts: {
      locked: Array<Record<string, unknown>>;
      gradRow?: {
        memberId: string;
        modalityId: string;
        currentRankId: string | null;
        showOnPublicPage?: boolean;
      } | null;
      onSave?: (row: unknown) => void;
      onCreate?: (data: unknown) => void;
      setLock?: ReturnType<typeof vi.fn>;
    }) {
      const setLock = opts.setLock ?? vi.fn().mockReturnThis();
      return {
        getRepository: vi.fn().mockReturnValue({
          createQueryBuilder: vi.fn().mockReturnValue({
            setLock,
            where: vi.fn().mockReturnThis(),
            getMany: vi.fn().mockResolvedValue(opts.locked.map((row) => ({ ...row }))),
          }),
        }),
        save: vi.fn(async (row: unknown) => {
          opts.onSave?.(row);
          return row;
        }),
        findOneBy: vi.fn(
          async (
            _Entity: unknown,
            where: { memberId?: string; id?: string; modalityId?: string },
          ) => {
            if (where.id) return { id: where.id, fullName: "Ana" };
            if (where.memberId && where.modalityId !== undefined) {
              return opts.gradRow ? { ...opts.gradRow } : null;
            }
            if (where.memberId) return { id: where.memberId, fullName: "Ana" };
            return null;
          },
        ),
        create: vi.fn((_E: unknown, data: object) => {
          opts.onCreate?.(data);
          return data;
        }),
        find: vi.fn(),
        delete: vi.fn(),
        setLock,
      };
    }

    it("PASSED auto-promotes and finalize completes session", async () => {
      sessions.findOneBy.mockResolvedValue({ ...baseSession });
      ranks.find.mockResolvedValue(beltRanks());
      const passCandidate = {
        id: "c1",
        memberId: "m1",
        sessionId: "s1",
        startingRankId: "r1",
        targetRankId: "r2",
        outcome: "PENDING",
        awardedRankId: null,
      };
      candidates.find.mockResolvedValue([{ ...passCandidate, outcome: "PASSED" }]);
      const manager = lockedManager({
        locked: [passCandidate],
        gradRow: {
          memberId: "m1",
          modalityId: MOD,
          currentRankId: "r1",
          showOnPublicPage: true,
        },
      });
      dataSource.transaction.mockImplementation(async (fn) => fn(manager));

      const result = await service.recordResults(
        "s1",
        { finalize: true, results: [{ memberId: "m1", outcome: "PASSED" }] },
        actor as never,
      );
      expect(manager.setLock).toHaveBeenCalledWith("pessimistic_write");
      expect(result.passedCount).toBe(1);
      expect(result.warnings).toEqual([]);
      expect(result.promotedMembers[0]).toMatchObject({
        memberId: "m1",
        newRankName: "Amarelo",
      });
    });

    it("FAILED and ABSENT leave rank unchanged when not previously passed", async () => {
      sessions.findOneBy.mockResolvedValue({ ...baseSession });
      ranks.find.mockResolvedValue(beltRanks());
      const candidate = {
        id: "c1",
        memberId: "m1",
        sessionId: "s1",
        startingRankId: "r1",
        targetRankId: "r2",
        outcome: "PENDING",
        awardedRankId: null,
      };
      candidates.find.mockResolvedValue([{ ...candidate, outcome: "FAILED" }]);
      const saves: unknown[] = [];
      dataSource.transaction.mockImplementation(async (fn) =>
        fn(
          lockedManager({
            locked: [candidate],
            gradRow: { memberId: "m1", modalityId: MOD, currentRankId: "r1" },
            onSave: (row) => saves.push(row),
          }),
        ),
      );

      await service.recordResults(
        "s1",
        { results: [{ memberId: "m1", outcome: "FAILED", notes: "  not ready " }] },
        actor as never,
      );
      expect(saves.some((r) => (r as { currentRankId?: string }).currentRankId === "r2")).toBe(false);
    });

    it("PASS→FAIL restores startingRankId when current rank still matches award", async () => {
      sessions.findOneBy.mockResolvedValue({ ...baseSession });
      ranks.find.mockResolvedValue(beltRanks());
      const candidate = {
        id: "c1",
        memberId: "m1",
        sessionId: "s1",
        startingRankId: "r1",
        targetRankId: "r2",
        outcome: "PASSED",
        awardedRankId: "r2",
      };
      candidates.find.mockResolvedValue([{ ...candidate, outcome: "FAILED" }]);
      const gradSaves: Array<{ currentRankId: string }> = [];
      dataSource.transaction.mockImplementation(async (fn) =>
        fn(
          lockedManager({
            locked: [candidate],
            gradRow: { memberId: "m1", modalityId: MOD, currentRankId: "r2" },
            onSave: (row) => {
              if ((row as { currentRankId?: string }).currentRankId) {
                gradSaves.push(row as { currentRankId: string });
              }
            },
          }),
        ),
      );

      await service.recordResults(
        "s1",
        { results: [{ memberId: "m1", outcome: "FAILED" }] },
        actor as never,
      );
      expect(gradSaves.some((g) => g.currentRankId === "r1")).toBe(true);
    });

    it("PASS→PENDING clears award and restores only when current rank matches", async () => {
      sessions.findOneBy.mockResolvedValue({ ...baseSession });
      ranks.find.mockResolvedValue(beltRanks());
      const candidate = {
        id: "c1",
        memberId: "m1",
        sessionId: "s1",
        startingRankId: "r1",
        targetRankId: "r2",
        outcome: "PASSED",
        awardedRankId: "r2",
      };
      candidates.find.mockResolvedValue([{ ...candidate, outcome: "PENDING" }]);
      const gradSaves: Array<{ currentRankId: string }> = [];
      dataSource.transaction.mockImplementation(async (fn) =>
        fn(
          lockedManager({
            locked: [candidate],
            gradRow: { memberId: "m1", modalityId: MOD, currentRankId: "r2" },
            onSave: (row) => {
              if ((row as { currentRankId?: string }).currentRankId) {
                gradSaves.push(row as { currentRankId: string });
              }
            },
          }),
        ),
      );

      const result = await service.recordResults(
        "s1",
        { results: [{ memberId: "m1", outcome: "PENDING" }] },
        actor as never,
      );
      expect(gradSaves.some((g) => g.currentRankId === "r1")).toBe(true);
      expect(result.warnings).toEqual([]);
    });

    it("PASS→FAIL keeps newer promotion and returns a warning", async () => {
      sessions.findOneBy.mockResolvedValue({ ...baseSession });
      ranks.find.mockResolvedValue(beltRanks());
      const candidate = {
        id: "c1",
        memberId: "m1",
        sessionId: "s1",
        startingRankId: "r1",
        targetRankId: "r2",
        outcome: "PASSED",
        awardedRankId: "r2",
      };
      candidates.find.mockResolvedValue([{ ...candidate, outcome: "FAILED", awardedRankId: null }]);
      const gradSaves: Array<{ currentRankId: string }> = [];
      dataSource.transaction.mockImplementation(async (fn) =>
        fn(
          lockedManager({
            locked: [candidate],
            gradRow: { memberId: "m1", modalityId: MOD, currentRankId: "r3" },
            onSave: (row) => {
              if ((row as { currentRankId?: string }).currentRankId) {
                gradSaves.push(row as { currentRankId: string });
              }
            },
          }),
        ),
      );

      const result = await service.recordResults(
        "s1",
        { results: [{ memberId: "m1", outcome: "FAILED" }] },
        actor as never,
      );
      expect(gradSaves.some((g) => g.currentRankId === "r1")).toBe(false);
      expect(result.warnings[0]).toContain(GRADUATION_MESSAGES.rankNotReverted);
    });

    it("rejects missing candidate and completed session", async () => {
      sessions.findOneBy.mockResolvedValue({ ...baseSession, status: "COMPLETED" });
      await expect(
        service.recordResults("s1", { results: [{ memberId: "m1", outcome: "PASSED" }] }, actor as never),
      ).rejects.toThrow(GRADUATION_MESSAGES.completedLocked);

      sessions.findOneBy.mockResolvedValue({ ...baseSession });
      ranks.find.mockResolvedValue(beltRanks());
      candidates.find.mockResolvedValue([]);
      dataSource.transaction.mockImplementation(async (fn) =>
        fn(lockedManager({ locked: [], gradRow: null })),
      );
      await expect(
        service.recordResults("s1", { results: [{ memberId: "mX", outcome: "PASSED" }] }, actor as never),
      ).rejects.toThrow(GRADUATION_MESSAGES.candidateMissing);
    });

    it("rejects invalid awarded rank on PASSED", async () => {
      sessions.findOneBy.mockResolvedValue({ ...baseSession });
      ranks.find.mockResolvedValue(beltRanks());
      candidates.find.mockResolvedValue([]);
      dataSource.transaction.mockImplementation(async (fn) =>
        fn(
          lockedManager({
            locked: [
              {
                id: "c1",
                memberId: "m1",
                startingRankId: "r1",
                targetRankId: "r2",
                outcome: "PENDING",
              },
            ],
            gradRow: null,
          }),
        ),
      );
      await expect(
        service.recordResults(
          "s1",
          { results: [{ memberId: "m1", outcome: "PASSED", awardedRankId: "unknown" }] },
          actor as never,
        ),
      ).rejects.toThrow(GRADUATION_MESSAGES.rankWrongModality);
    });

    it("creates member graduation on PASSED when no prior row exists", async () => {
      sessions.findOneBy.mockResolvedValue({ ...baseSession });
      ranks.find.mockResolvedValue(beltRanks());
      const passCandidate = {
        id: "c1",
        memberId: "m1",
        startingRankId: null,
        targetRankId: "r1",
        outcome: "PENDING",
        awardedRankId: null,
      };
      candidates.find.mockResolvedValue([{ ...passCandidate, outcome: "PASSED" }]);
      const created: unknown[] = [];
      dataSource.transaction.mockImplementation(async (fn) =>
        fn(
          lockedManager({
            locked: [passCandidate],
            gradRow: null,
            onCreate: (data) => created.push(data),
          }),
        ),
      );

      await service.recordResults(
        "s1",
        { results: [{ memberId: "m1", outcome: "PASSED" }] },
        actor as never,
      );
      expect(created.some((row) => (row as { currentRankId?: string }).currentRankId === "r1")).toBe(
        true,
      );
    });

    it("rejects awarded rank that belongs to another modality", async () => {
      sessions.findOneBy.mockResolvedValue({ ...baseSession });
      ranks.find.mockResolvedValue([
        { id: "rX", modalityId: "other", name: "X", colorHex: "#111111", sortOrder: 0 },
      ]);
      candidates.find.mockResolvedValue([]);
      dataSource.transaction.mockImplementation(async (fn) =>
        fn(
          lockedManager({
            locked: [
              {
                memberId: "m1",
                startingRankId: null,
                targetRankId: "rX",
                outcome: "PENDING",
              },
            ],
            gradRow: null,
          }),
        ),
      );
      await expect(
        service.recordResults(
          "s1",
          { results: [{ memberId: "m1", outcome: "PASSED", awardedRankId: "rX" }] },
          actor as never,
        ),
      ).rejects.toThrow(GRADUATION_MESSAGES.rankWrongModality);
    });

    it("ABSENT after PASSED restores starting rank", async () => {
      sessions.findOneBy.mockResolvedValue({ ...baseSession });
      ranks.find.mockResolvedValue(beltRanks());
      const candidate = {
        id: "c1",
        memberId: "m1",
        startingRankId: "r1",
        targetRankId: "r2",
        outcome: "PASSED",
        awardedRankId: "r2",
      };
      candidates.find.mockResolvedValue([{ ...candidate, outcome: "ABSENT" }]);
      const gradSaves: Array<{ currentRankId: string }> = [];
      dataSource.transaction.mockImplementation(async (fn) =>
        fn(
          lockedManager({
            locked: [candidate],
            gradRow: { memberId: "m1", modalityId: MOD, currentRankId: "r2" },
            onSave: (row) => {
              if ((row as { currentRankId?: string }).currentRankId) {
                gradSaves.push(row as { currentRankId: string });
              }
            },
          }),
        ),
      );
      await service.recordResults(
        "s1",
        { results: [{ memberId: "m1", outcome: "ABSENT" }] },
        actor as never,
      );
      expect(gradSaves.some((g) => g.currentRankId === "r1")).toBe(true);
    });
  });

  describe("listPublic", () => {
    it("returns cache hit without querying database", async () => {
      const cached = [{ modalityId: "mod1", modalityName: "Cached" }];
      redis.getJson.mockResolvedValue(cached);
      await expect(service.listPublic()).resolves.toEqual(cached);
      expect(dataSource.query).not.toHaveBeenCalled();
    });

    it("builds payload from RGPD-safe rows and caches", async () => {
      redis.getJson.mockResolvedValue(null);
      dataSource.query.mockResolvedValue([
        {
          modalityId: MOD,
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
      const sql = String(dataSource.query.mock.calls[0]?.[0] ?? "");
      expect(sql).toContain('m."isAthlete" = true');
      // Only athletes with a recorded publication consent (RGPD).
      expect(sql).toContain('m."publicationConsentAt" IS NOT NULL');
      expect(sql).toContain('"MemberModality"');
      expect(sql).toContain('mm."endedAt" IS NULL');
      expect(redis.setJson).toHaveBeenCalledWith(
        PUBLIC_GRADUATIONS_CACHE_KEY,
        payload,
        120,
      );
    });

    it("sorts public ranks by sortOrder descending within a modality", async () => {
      redis.getJson.mockResolvedValue(null);
      dataSource.query.mockResolvedValue([
        {
          modalityId: MOD,
          modalityName: "Boxe",
          modalitySlug: "boxe",
          rankId: "r1",
          rankName: "Branco",
          colorHex: "#fff",
          sortOrder: 0,
          fullName: "A",
          promotedAt: null,
        },
        {
          modalityId: MOD,
          modalityName: "Boxe",
          modalitySlug: "boxe",
          rankId: "r2",
          rankName: "Amarelo",
          colorHex: "#ff0",
          sortOrder: 2,
          fullName: "B",
          promotedAt: null,
        },
      ]);
      const payload = (await service.listPublic()) as Array<{
        ranks: Array<{ rankId: string }>;
      }>;
      expect(payload[0]?.ranks.map((r) => r.rankId)).toEqual(["r2", "r1"]);
    });
  });
});