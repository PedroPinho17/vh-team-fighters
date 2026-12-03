import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { QueryFailedError } from "typeorm";
import {
  BillingCycle,
  Enrollment,
  EnrollmentStatus,
  Member,
  MemberStatus,
  PlanKind,
} from "@vh/database";
import { MembersService } from "./members.service";
import { mockQb } from "../testing/query-builder.mock";

const trainingPlan = {
  id: "plan-t",
  name: "Mensalidade",
  kind: PlanKind.TRAINING,
  billingCycle: BillingCycle.MONTHLY,
  amountCents: 3000,
  active: true,
};
const membershipPlan = {
  id: "plan-m",
  name: "Quota anual",
  kind: PlanKind.MEMBERSHIP,
  billingCycle: BillingCycle.ANNUAL,
  amountCents: 2000,
  active: true,
};

function uniqueViolation(constraint: string) {
  return new QueryFailedError("insert", [], { code: "23505", constraint } as never);
}

describe("MembersService", () => {
  const members = {
    create: vi.fn((x) => x),
    save: vi.fn(async (x) => ({ id: "m-new", ...x })),
    findOneBy: vi.fn(),
    remove: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const plans = { findOneBy: vi.fn(), find: vi.fn() };
  const charges = { count: vi.fn(), find: vi.fn(), createQueryBuilder: vi.fn() };
  const payments = { count: vi.fn(), find: vi.fn() };
  const enrollments = { findOneBy: vi.fn() };
  const txManager = {
    create: vi.fn((_entity: unknown, x: unknown) => x),
    save: vi.fn(async (x: object) => ({ id: "m-conv", ...x })),
    update: vi.fn(),
  };
  const dataSource = { transaction: vi.fn(async (cb: (m: unknown) => unknown) => cb(txManager)) };
  const modules = { isEnabled: vi.fn() };
  const audit = { record: vi.fn() };
  let service: MembersService;

  beforeEach(() => {
    vi.clearAllMocks();
    modules.isEnabled.mockResolvedValue(true);
    members.create.mockImplementation((x) => x);
    members.save.mockImplementation(async (x) => ({ id: "m-new", ...x }));
    plans.findOneBy.mockImplementation(async ({ id }: { id: string }) =>
      id === "plan-t" ? trainingPlan : id === "plan-m" ? membershipPlan : null,
    );
    service = new MembersService(
      members as never,
      plans as never,
      charges as never,
      payments as never,
      enrollments as never,
      dataSource as never,
      modules as never,
      audit as never,
    );
  });

  describe("create invariants", () => {
    it("requires athlete or member", async () => {
      await expect(service.create({ fullName: "Ana" })).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.create({ fullName: "Ana", isAthlete: false, isMember: false }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(members.save).not.toHaveBeenCalled();
    });

    it("trainingPlanId must be a TRAINING plan", async () => {
      await expect(
        service.create({ fullName: "Ana", isAthlete: true, trainingPlanId: "plan-m" }),
      ).rejects.toThrow(/TRAINING/);
    });

    it("membershipPlanId must be a MEMBERSHIP plan", async () => {
      await expect(
        service.create({ fullName: "Ana", isMember: true, membershipPlanId: "plan-t" }),
      ).rejects.toThrow(/MEMBERSHIP/);
    });

    it("unknown plan → 400", async () => {
      await expect(
        service.create({ fullName: "Ana", isAthlete: true, trainingPlanId: "ghost" }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("clears memberNumber and membership plan when not a member", async () => {
      const saved = await service.create({
        fullName: " Ana ",
        isAthlete: true,
        isMember: false,
        memberNumber: "42",
        trainingPlanId: "plan-t",
        membershipPlanId: "plan-m",
      });
      expect(saved).toMatchObject({
        fullName: "Ana",
        memberNumber: null,
        membershipPlanId: null,
        trainingPlanId: "plan-t",
        status: MemberStatus.ACTIVE,
      });
    });

    it("keeps memberNumber for members and normalizes empty strings to null", async () => {
      const saved = await service.create({
        fullName: "Rui",
        isMember: true,
        memberNumber: "7",
        email: "  ",
        membershipPlanId: "plan-m",
      });
      expect(saved).toMatchObject({ memberNumber: "7", email: null, membershipPlanId: "plan-m" });
    });

    it("unique memberNumber → 409 in pt-PT", async () => {
      members.save.mockRejectedValueOnce(uniqueViolation("Member_memberNumber_key"));
      await expect(
        service.create({ fullName: "Rui", isMember: true, memberNumber: "7" }),
      ).rejects.toThrow(new ConflictException("Já existe um sócio com este número."));
    });

    it("rejects a malformed birthDate", async () => {
      await expect(
        service.create({ fullName: "Ana", isAthlete: true, birthDate: "01/02/2000" }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("403 when the payments module is disabled for an athlete", async () => {
      modules.isEnabled.mockImplementation(async (key: string) => key !== "payments");
      await expect(
        service.create({ fullName: "Ana", isAthlete: true }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("403 when both billing modules are disabled", async () => {
      modules.isEnabled.mockResolvedValue(false);
      await expect(service.list({})).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe("patch", () => {
    const existing = () => ({
      id: "m1",
      fullName: "Rui",
      isAthlete: true,
      isMember: true,
      memberNumber: "7",
      trainingPlanId: "plan-t",
      membershipPlanId: "plan-m",
      status: MemberStatus.ACTIVE,
    });

    it("clears memberNumber and membership plan when isMember becomes false", async () => {
      members.findOneBy.mockResolvedValue(existing());
      const saved = await service.patch("m1", { isMember: false });
      expect(saved).toMatchObject({ isMember: false, memberNumber: null, membershipPlanId: null, trainingPlanId: "plan-t" });
    });

    it("refuses to drop both profiles", async () => {
      members.findOneBy.mockResolvedValue(existing());
      await expect(
        service.patch("m1", { isAthlete: false, isMember: false }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("does not overwrite fields that were not sent", async () => {
      members.findOneBy.mockResolvedValue(existing());
      const saved = await service.patch("m1", { notes: "ok" });
      expect(saved).toMatchObject({ fullName: "Rui", memberNumber: "7", notes: "ok" });
    });

    it("404 for unknown member", async () => {
      members.findOneBy.mockResolvedValue(null);
      await expect(service.patch("x", { notes: "a" })).rejects.toBeInstanceOf(NotFoundException);
    });

    it("duplicate memberNumber → 409", async () => {
      members.findOneBy.mockResolvedValue(existing());
      members.save.mockRejectedValueOnce(uniqueViolation("Member_memberNumber_key"));
      await expect(service.patch("m1", { memberNumber: "8" })).rejects.toBeInstanceOf(
        ConflictException,
      );
    });
  });

  describe("remove", () => {
    it("archives to LEFT when billing history exists", async () => {
      const row = { id: "m1", status: MemberStatus.ACTIVE };
      members.findOneBy.mockResolvedValue(row);
      charges.count.mockResolvedValue(2);
      payments.count.mockResolvedValue(0);
      members.save.mockImplementation(async (x) => x);
      const res = await service.remove("m1");
      expect(res).toMatchObject({ status: MemberStatus.LEFT });
      expect(members.remove).not.toHaveBeenCalled();
    });

    it("deletes when there is no billing history", async () => {
      members.findOneBy.mockResolvedValue({ id: "m1" });
      charges.count.mockResolvedValue(0);
      payments.count.mockResolvedValue(0);
      await expect(service.remove("m1")).resolves.toEqual({ ok: true });
      expect(members.remove).toHaveBeenCalled();
    });
  });

  describe("list", () => {
    it("includes plan summaries and overdueCount", async () => {
      const row = {
        id: "m1",
        fullName: "Ana",
        trainingPlanId: "plan-t",
        membershipPlanId: null,
        trainingPlan: { leak: true },
      };
      const qb = mockQb({ getManyAndCount: [[row], 1] });
      members.createQueryBuilder.mockReturnValue(qb);
      plans.find.mockResolvedValue([trainingPlan]);
      charges.createQueryBuilder.mockReturnValue(
        mockQb({ getRawMany: [{ memberId: "m1", count: "2" }] }),
      );

      const res = await service.list({ type: "athlete", status: "ACTIVE", search: "an", page: "1", limit: "20" });
      expect(res).toMatchObject({ total: 1, page: 1, limit: 20 });
      expect(res.items[0]).toMatchObject({
        id: "m1",
        overdueCount: 2,
        trainingPlan: { id: "plan-t", name: "Mensalidade", kind: PlanKind.TRAINING },
        membershipPlan: null,
      });
      const clauses = qb.andWhere.mock.calls.map((c) => c[0]);
      expect(clauses).toContain("m.isAthlete = true");
      expect(clauses).toContain("m.status = :status");
    });

    it("rejects invalid type/status filters", async () => {
      await expect(service.list({ type: "x" })).rejects.toBeInstanceOf(BadRequestException);
      await expect(service.list({ status: "x" })).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe("convertEnrollment", () => {
    const enrollment = {
      id: "e1",
      name: "João Costa",
      email: "joao@example.com",
      phone: "912345678",
      erasedAt: null,
    };

    it("creates an athlete linked to the enrollment and marks it HANDLED", async () => {
      enrollments.findOneBy.mockResolvedValue(enrollment);
      members.findOneBy.mockResolvedValue(null);
      const res = await service.convertEnrollment(
        "e1",
        { trainingPlanId: "plan-t" },
        { id: "u1", role: "ADMIN" },
      );
      expect(res).toMatchObject({
        fullName: "João Costa",
        isAthlete: true,
        isMember: false,
        enrollmentId: "e1",
        trainingPlanId: "plan-t",
        status: MemberStatus.ACTIVE,
      });
      expect(txManager.create).toHaveBeenCalledWith(Member, expect.objectContaining({ enrollmentId: "e1" }));
      expect(txManager.update).toHaveBeenCalledWith(
        Enrollment,
        { id: "e1" },
        { status: EnrollmentStatus.HANDLED },
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: "ENROLLMENT_CONVERTED", entityId: "m-conv" }),
      );
    });

    it("409 when the enrollment was already converted", async () => {
      enrollments.findOneBy.mockResolvedValue(enrollment);
      members.findOneBy.mockResolvedValue({ id: "m-old", enrollmentId: "e1" });
      await expect(service.convertEnrollment("e1", {})).rejects.toBeInstanceOf(ConflictException);
      expect(txManager.save).not.toHaveBeenCalled();
    });

    it("409 when a concurrent conversion hits the unique enrollmentId index", async () => {
      enrollments.findOneBy.mockResolvedValue(enrollment);
      members.findOneBy.mockResolvedValue(null);
      dataSource.transaction.mockRejectedValueOnce(uniqueViolation("Member_enrollmentId_key"));
      await expect(service.convertEnrollment("e1", {})).rejects.toThrow(/já foi convertida/);
    });

    it("404 for a missing or erased enrollment", async () => {
      enrollments.findOneBy.mockResolvedValue(null);
      await expect(service.convertEnrollment("e1", {})).rejects.toBeInstanceOf(NotFoundException);
      enrollments.findOneBy.mockResolvedValue({ ...enrollment, erasedAt: new Date() });
      await expect(service.convertEnrollment("e1", {})).rejects.toBeInstanceOf(NotFoundException);
    });

    it("403 when the payments module is disabled", async () => {
      modules.isEnabled.mockImplementation(async (key: string) => key !== "payments");
      await expect(service.convertEnrollment("e1", {})).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("validates the training plan kind", async () => {
      enrollments.findOneBy.mockResolvedValue(enrollment);
      members.findOneBy.mockResolvedValue(null);
      await expect(
        service.convertEnrollment("e1", { trainingPlanId: "plan-m" }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
