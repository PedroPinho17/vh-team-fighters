import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictException, HttpException, NotFoundException } from "@nestjs/common";
import { Member } from "@vh/database";
import { mockQb } from "../testing/query-builder.mock";

vi.mock("@vh/database", () => ({
  Enrollment: class Enrollment {},
  Member: class Member {},
  EnrollmentStatus: {
    NEW: "NEW",
    SENT: "SENT",
    FAILED: "FAILED",
    HANDLED: "HANDLED",
  },
}));

import { EnrollmentsService, ENROLLMENT_HAS_MEMBER_MESSAGE } from "./enrollments.service";

describe("EnrollmentsService", () => {
  const enrollments = {
    create: vi.fn((x) => x),
    save: vi.fn(),
    find: vi.fn(),
    createQueryBuilder: vi.fn(),
    findOneBy: vi.fn(),
    delete: vi.fn(),
  };
  const members = { existsBy: vi.fn() };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const redis = { client: null };
  const queue = { add: vi.fn().mockResolvedValue(undefined) };
  let service: EnrollmentsService;

  beforeEach(() => {
    vi.clearAllMocks();
    audit.record.mockResolvedValue(undefined);
    service = new EnrollmentsService(
      enrollments as never,
      redis as never,
      queue as never,
      audit as never,
      members as never,
    );
    service.onModuleInit();
  });

  it("ignores honeypot submissions", async () => {
    const res = await service.create(
      {
        name: "Bot",
        email: "bot@example.com",
        privacyConsent: true,
        website: "http://spam",
      },
      "1.1.1.1",
    );
    expect(res).toEqual({ ok: true, id: "ignored" });
    expect(enrollments.save).not.toHaveBeenCalled();
  });

  it("creates enrollment when consent is given", async () => {
    enrollments.save.mockResolvedValue({ id: "e1" });
    const res = await service.create(
      {
        name: "Ana",
        email: "ana@example.com",
        privacyConsent: true,
        phone: "910000000",
        message: "Olá",
      },
      "9.9.9.9",
    );
    expect(res).toEqual({ ok: true, id: "e1" });
    expect(enrollments.save).toHaveBeenCalled();
    expect(queue.add).toHaveBeenCalled();
  });

  it("rate-limits after 5 requests from same IP", async () => {
    enrollments.save.mockResolvedValue({ id: "e" });
    for (let i = 0; i < 5; i++) {
      await service.create(
        { name: "A", email: "a@example.com", privacyConsent: true },
        "8.8.8.8",
      );
    }
    await expect(
      service.create(
        { name: "A", email: "a@example.com", privacyConsent: true },
        "8.8.8.8",
      ),
    ).rejects.toBeInstanceOf(HttpException);
  });

  it("erases personal data for GDPR", async () => {
    const row = {
      id: "e2",
      erasedAt: null,
      status: "NEW",
    };
    enrollments.findOneBy.mockResolvedValue(row);
    enrollments.save.mockResolvedValue({});
    await service.eraseGdpr("e2");
    expect(enrollments.save).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Apagado (RGPD)",
        phone: null,
        message: null,
      }),
    );
  });

  it("exports GDPR JSON for an active enrollment", async () => {
    enrollments.findOneBy.mockResolvedValue({
      id: "e3",
      erasedAt: null,
      name: "Ana",
      email: "ana@example.com",
      phone: null,
      message: "x",
      status: "NEW",
      privacyConsent: true,
      consentAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const payload = await service.exportGdpr("e3");
    expect(payload.format).toBe("vh-enrollment-gdpr-v1");
    expect(payload.enrollment.email).toBe("ana@example.com");
  });

  it("updates status and retries email", async () => {
    enrollments.findOneBy
      .mockResolvedValueOnce({
        id: "e4",
        erasedAt: null,
        status: "FAILED",
      })
      .mockResolvedValueOnce({
        id: "e4",
        erasedAt: null,
        status: "FAILED",
      });
    enrollments.save.mockResolvedValue({ id: "e4", status: "HANDLED" });
    await service.updateStatus("e4", { status: "HANDLED" });
    await service.retryEmail("e4");
    expect(queue.add).toHaveBeenCalled();
  });

  it("lists only non-erased enrollments, newest first, in one query", async () => {
    const qb = mockQb({ getRawAndEntities: { entities: [], raw: [] } });
    enrollments.createQueryBuilder.mockReturnValue(qb);
    await service.listAdmin();
    expect(qb.where).toHaveBeenCalledWith("e.erasedAt IS NULL");
    expect(qb.orderBy).toHaveBeenCalledWith("e.createdAt", "DESC");
    expect(enrollments.createQueryBuilder).toHaveBeenCalledTimes(1);
  });

  describe("admin create / read / update / delete", () => {
    const actor = { id: "u1", role: "ADMIN" };

    function mockGetById(row: unknown, convertedMemberId: string | null = null) {
      const qb = mockQb({
        getRawAndEntities: {
          entities: row ? [row] : [],
          raw: row ? [{ e_id: (row as { id: string }).id, convertedMemberId }] : [],
        },
      });
      enrollments.createQueryBuilder.mockReturnValue(qb);
      return qb;
    }

    it("getById returns the row with convertedMemberId", async () => {
      const qb = mockGetById({ id: "e1", name: "Ana" }, "m1");
      const row = await service.getById("e1");
      expect(row).toEqual({ id: "e1", name: "Ana", convertedMemberId: "m1" });
      expect(qb.where).toHaveBeenCalledWith("e.id = :id", { id: "e1" });
      expect(qb.andWhere).toHaveBeenCalledWith("e.erasedAt IS NULL");
    });

    it("getById throws 404 when missing or erased", async () => {
      mockGetById(null);
      await expect(service.getById("nope")).rejects.toBeInstanceOf(NotFoundException);
    });

    it("createAdmin saves with consent, status NEW, enqueues email and audits", async () => {
      enrollments.save.mockResolvedValue({ id: "e9" });
      mockGetById({ id: "e9", name: "Rui" });
      const res = await service.createAdmin(
        { name: "Rui", email: "rui@example.com", privacyConsent: true, message: "notas" },
        actor,
      );
      expect(enrollments.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Rui",
          privacyConsent: true,
          status: "NEW",
          consentAt: expect.any(Date),
        }),
      );
      expect(queue.add).toHaveBeenCalledWith(
        "send",
        { enrollmentId: "e9" },
        expect.any(Object),
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "ENROLLMENT_CREATED",
          entityType: "Enrollment",
          entityId: "e9",
          actorUserId: "u1",
          actorRole: "ADMIN",
        }),
      );
      expect(res).toMatchObject({ id: "e9", convertedMemberId: null });
    });

    it("createAdmin is not rate-limited", async () => {
      enrollments.save.mockResolvedValue({ id: "e" });
      mockGetById({ id: "e" });
      for (let i = 0; i < 8; i++) {
        await service.createAdmin(
          { name: "Ana", email: "a@example.com", privacyConsent: true },
          actor,
        );
      }
      expect(enrollments.save).toHaveBeenCalledTimes(8);
    });

    it("updateAdmin changes contact fields only, never status, and audits field names", async () => {
      const row = {
        id: "e1",
        erasedAt: null,
        status: "HANDLED",
        name: "Old",
        email: "old@example.com",
        phone: "1",
        message: "m",
      };
      enrollments.findOneBy.mockResolvedValue(row);
      enrollments.save.mockResolvedValue(row);
      mockGetById(row);
      await service.updateAdmin(
        "e1",
        { name: " Novo ", email: "new@example.com", phone: "", message: "notas" },
        actor,
      );
      expect(enrollments.save).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Novo",
          email: "new@example.com",
          phone: null,
          message: "notas",
          status: "HANDLED",
        }),
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "ENROLLMENT_UPDATED",
          entityId: "e1",
          metadata: { fields: ["name", "email", "phone", "message"] },
        }),
      );
    });

    it("updateAdmin throws 404 for erased enrollments", async () => {
      enrollments.findOneBy.mockResolvedValue({ id: "e1", erasedAt: new Date() });
      await expect(service.updateAdmin("e1", { name: "Xx" }, actor)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(enrollments.save).not.toHaveBeenCalled();
    });

    it("removeAdmin hard-deletes when no member was created from it", async () => {
      enrollments.findOneBy.mockResolvedValue({ id: "e1", erasedAt: null });
      members.existsBy.mockResolvedValue(false);
      enrollments.delete.mockResolvedValue({ affected: 1 });
      await expect(service.removeAdmin("e1", actor)).resolves.toEqual({ ok: true });
      expect(members.existsBy).toHaveBeenCalledWith({ enrollmentId: "e1" });
      expect(enrollments.delete).toHaveBeenCalledWith({ id: "e1" });
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: "ENROLLMENT_DELETED", entityId: "e1" }),
      );
    });

    it("removeAdmin throws 409 when converted to a member", async () => {
      enrollments.findOneBy.mockResolvedValue({ id: "e1", erasedAt: null });
      members.existsBy.mockResolvedValue(true);
      await expect(service.removeAdmin("e1", actor)).rejects.toMatchObject({
        message: ENROLLMENT_HAS_MEMBER_MESSAGE,
      });
      await expect(service.removeAdmin("e1", actor)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(enrollments.delete).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it("removeAdmin throws 404 for erased/missing enrollments", async () => {
      enrollments.findOneBy.mockResolvedValue(null);
      await expect(service.removeAdmin("e1", actor)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it("an audit failure does not fail the delete", async () => {
      enrollments.findOneBy.mockResolvedValue({ id: "e1", erasedAt: null });
      members.existsBy.mockResolvedValue(false);
      audit.record.mockRejectedValue(new Error("db down"));
      await expect(service.removeAdmin("e1", actor)).resolves.toEqual({ ok: true });
    });
  });

  it("adds convertedMemberId from a LEFT JOIN on Member.enrollmentId", async () => {
    const qb = mockQb({
      getRawAndEntities: {
        entities: [
          { id: "e1", name: "Ana" },
          { id: "e2", name: "Rui" },
        ],
        raw: [
          { e_id: "e1", convertedMemberId: "m-ana" },
          { e_id: "e2", convertedMemberId: null },
        ],
      },
    });
    enrollments.createQueryBuilder.mockReturnValue(qb);
    const rows = await service.listAdmin();
    expect(qb.leftJoin).toHaveBeenCalledWith(Member, "mem", "mem.enrollmentId = e.id");
    expect(qb.addSelect).toHaveBeenCalledWith("mem.id", "convertedMemberId");
    expect(rows).toEqual([
      { id: "e1", name: "Ana", convertedMemberId: "m-ana" },
      { id: "e2", name: "Rui", convertedMemberId: null },
    ]);
  });
});
