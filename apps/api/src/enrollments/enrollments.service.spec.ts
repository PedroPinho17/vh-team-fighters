import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictException, HttpException, NotFoundException } from "@nestjs/common";
import { Enrollment, Member } from "@vh/database";
import { mockQb } from "../testing/query-builder.mock";

vi.mock("@vh/database", () => ({
  Enrollment: class Enrollment {},
  Member: class Member {},
  SiteSettings: class SiteSettings {},
  ContactSettings: class ContactSettings {},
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
  const txEnrollments = {
    createQueryBuilder: vi.fn(),
    delete: vi.fn(),
  };
  const txMembers = { existsBy: vi.fn() };
  const manager = {
    getRepository: vi.fn((entity: unknown) => {
      if (entity === Enrollment) return txEnrollments;
      if (entity === Member) return txMembers;
      return undefined;
    }),
  };
  const dataSource = { transaction: vi.fn(async (cb: (m: unknown) => unknown) => cb(manager)) };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const redis = { client: null };
  const queue = { add: vi.fn().mockResolvedValue(undefined) };
  let service: EnrollmentsService;

  beforeEach(() => {
    vi.clearAllMocks();
    audit.record.mockResolvedValue(undefined);
    queue.add.mockResolvedValue(undefined);
    dataSource.transaction.mockImplementation(async (cb: (m: unknown) => unknown) => cb(manager));
    manager.getRepository.mockImplementation((entity: unknown) => {
      if (entity === Enrollment) return txEnrollments;
      if (entity === Member) return txMembers;
      return undefined;
    });
    service = new EnrollmentsService(
      enrollments as never,
      redis as never,
      queue as never,
      audit as never,
      members as never,
      dataSource as never,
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

  it("audits the GDPR erase with the id only, never the erased data", async () => {
    enrollments.findOneBy.mockResolvedValue({
      id: "e2",
      erasedAt: null,
      status: "NEW",
      name: "Ana Silva",
      email: "ana@example.com",
      phone: "912345678",
      message: "Olá",
    });
    enrollments.save.mockResolvedValue({});
    await service.eraseGdpr("e2", { id: "u1", role: "ADMIN" });
    expect(audit.record).toHaveBeenCalledTimes(1);
    const entry = audit.record.mock.calls[0]![0] as Record<string, unknown>;
    expect(entry).toEqual({
      actorUserId: "u1",
      actorRole: "ADMIN",
      action: "ENROLLMENT_GDPR_ERASE",
      entityType: "Enrollment",
      entityId: "e2",
    });
    const serialized = JSON.stringify(entry);
    for (const value of ["Ana Silva", "ana@example.com", "912345678", "Olá"]) {
      expect(serialized).not.toContain(value);
    }
  });

  it("a failed audit write does not undo the GDPR erase", async () => {
    enrollments.findOneBy.mockResolvedValue({ id: "e2", erasedAt: null, status: "NEW" });
    enrollments.save.mockResolvedValue({});
    audit.record.mockRejectedValue(new Error("db down"));
    await expect(service.eraseGdpr("e2")).resolves.toEqual({ ok: true });
    expect(enrollments.save).toHaveBeenCalled();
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

  it("counts the requests still to handle (not erased, not handled)", async () => {
    const qb = mockQb({ getCount: 3 });
    enrollments.createQueryBuilder.mockReturnValue(qb);
    await expect(service.pendingCount()).resolves.toEqual({ count: 3 });
    expect(qb.where).toHaveBeenCalledWith("e.erasedAt IS NULL");
    expect(qb.andWhere).toHaveBeenCalledWith("e.status <> :handled", { handled: "HANDLED" });
  });

  it("lists one page of non-erased enrollments, newest first, with the total", async () => {
    const qb = mockQb({ getRawAndEntities: { entities: [], raw: [] }, getCount: 42 });
    enrollments.createQueryBuilder.mockReturnValue(qb);
    await expect(service.listAdmin("2", "10")).resolves.toEqual({ items: [], total: 42, page: 2, limit: 10 });
    expect(qb.where).toHaveBeenCalledWith("e.erasedAt IS NULL");
    expect(qb.orderBy).toHaveBeenCalledWith("e.createdAt", "DESC");
    expect(qb.addOrderBy).toHaveBeenCalledWith("e.id", "ASC");
    expect(qb.offset).toHaveBeenCalledWith(10);
    expect(qb.limit).toHaveBeenCalledWith(10);
    expect(enrollments.createQueryBuilder).toHaveBeenCalledTimes(1);
  });

  it("defaults to the first 25 and caps the page size at 100", async () => {
    const qb = mockQb();
    enrollments.createQueryBuilder.mockReturnValue(qb);
    await expect(service.listAdmin()).resolves.toMatchObject({ page: 1, limit: 25 });
    expect(qb.offset).toHaveBeenLastCalledWith(0);
    await expect(service.listAdmin("x", "5000")).resolves.toMatchObject({ page: 1, limit: 100 });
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

    it("createAdmin still returns the enrollment when enqueueEmail fails", async () => {
      enrollments.save.mockResolvedValue({ id: "e9" });
      mockGetById({ id: "e9", name: "Rui" });
      queue.add.mockRejectedValue(new Error("redis down"));
      const warn = vi.spyOn(service["logger"], "warn").mockImplementation(() => undefined);
      const res = await service.createAdmin(
        { name: "Rui", email: "rui@example.com", privacyConsent: true },
        actor,
      );
      expect(res).toMatchObject({ id: "e9" });
      expect(warn).toHaveBeenCalledWith(expect.stringContaining("e9"));
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: "ENROLLMENT_CREATED", entityId: "e9" }),
      );
      warn.mockRestore();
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

    it("removeAdmin hard-deletes under a FOR UPDATE lock when no member was created from it", async () => {
      const qb = mockQb({ getOne: { id: "e1", erasedAt: null } });
      txEnrollments.createQueryBuilder.mockReturnValue(qb);
      txMembers.existsBy.mockResolvedValue(false);
      txEnrollments.delete.mockResolvedValue({ affected: 1 });
      await expect(service.removeAdmin("e1", actor)).resolves.toEqual({ ok: true });
      expect(qb.setLock).toHaveBeenCalledWith("pessimistic_write");
      expect(qb.where).toHaveBeenCalledWith("e.id = :id", { id: "e1" });
      expect(txMembers.existsBy).toHaveBeenCalledWith({ enrollmentId: "e1" });
      expect(txEnrollments.delete).toHaveBeenCalledWith({ id: "e1" });
      expect(dataSource.transaction).toHaveBeenCalled();
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: "ENROLLMENT_DELETED", entityId: "e1" }),
      );
    });

    it("removeAdmin throws 409 when converted to a member (check inside the locked transaction)", async () => {
      const qb = mockQb({ getOne: { id: "e1", erasedAt: null } });
      txEnrollments.createQueryBuilder.mockReturnValue(qb);
      txMembers.existsBy.mockResolvedValue(true);
      await expect(service.removeAdmin("e1", actor)).rejects.toMatchObject({
        message: ENROLLMENT_HAS_MEMBER_MESSAGE,
      });
      await expect(service.removeAdmin("e1", actor)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(txEnrollments.delete).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it("removeAdmin throws 404 for erased/missing enrollments", async () => {
      txEnrollments.createQueryBuilder.mockReturnValue(mockQb({ getOne: null }));
      await expect(service.removeAdmin("e1", actor)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      txEnrollments.createQueryBuilder.mockReturnValue(
        mockQb({ getOne: { id: "e1", erasedAt: new Date() } }),
      );
      await expect(service.removeAdmin("e1", actor)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it("an audit failure does not fail the delete", async () => {
      txEnrollments.createQueryBuilder.mockReturnValue(
        mockQb({ getOne: { id: "e1", erasedAt: null } }),
      );
      txMembers.existsBy.mockResolvedValue(false);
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
    const { items: rows } = await service.listAdmin();
    expect(qb.leftJoin).toHaveBeenCalledWith(Member, "mem", "mem.enrollmentId = e.id");
    expect(qb.addSelect).toHaveBeenCalledWith("mem.id", "convertedMemberId");
    expect(rows).toEqual([
      { id: "e1", name: "Ana", convertedMemberId: "m-ana" },
      { id: "e2", name: "Rui", convertedMemberId: null },
    ]);
  });
});
