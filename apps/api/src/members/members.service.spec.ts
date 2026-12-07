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
  Charge,
  Member,
  MemberStatus,
  Payment,
  ChargeKind,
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
  const payments = { count: vi.fn(), find: vi.fn(), createQueryBuilder: vi.fn() };
  const enrollments = { findOneBy: vi.fn() };
  const people = { exists: vi.fn() };
  const reminderLogs = { createQueryBuilder: vi.fn() };
  const auditLogs = { createQueryBuilder: vi.fn() };
  const memberModalities = {
    find: vi.fn().mockResolvedValue([]),
    save: vi.fn(async (rows: unknown) => rows),
    create: vi.fn((row: unknown) => row),
    createQueryBuilder: vi.fn(),
  };
  const modalitiesRepo = { find: vi.fn().mockResolvedValue([]) };
  const billingAutomation = {
    ensureAthleteOnCreate: vi.fn(async () => undefined),
    recomputeCurrentMonthly: vi.fn(async () => 0),
    ensureRegistrationIfReactivate: vi.fn(async () => undefined),
    ensureBillingForActiveAthlete: vi.fn(async () => undefined),
  };
  // Transactional repositories used by remove().
  const txMembers = { createQueryBuilder: vi.fn(), save: vi.fn(async (x) => x), delete: vi.fn() };
  const txCharges = { count: vi.fn() };
  const txPayments = { count: vi.fn() };
  const txManager = {
    create: vi.fn((_entity: unknown, x: unknown) => x),
    save: vi.fn(async (x: object) => ({ id: "m-conv", ...x })),
    update: vi.fn(),
    // Binds the injected repositories to the transaction (identity in unit tests).
    withRepository: vi.fn((repo: unknown) => repo),
    getRepository: vi.fn((entity: unknown) =>
      entity === Member ? txMembers : entity === Charge ? txCharges : entity === Payment ? txPayments : undefined,
    ),
  };
  const dataSource = { transaction: vi.fn(async (cb: (m: unknown) => unknown) => cb(txManager)) };
  const modules = { isEnabled: vi.fn() };
  const audit = { record: vi.fn() };
  let service: MembersService;

  /** Module flags: payments / membership on or off. */
  function flags(payments: boolean, membership: boolean) {
    modules.isEnabled.mockImplementation(async (key: string) =>
      key === "payments" ? payments : key === "membership" ? membership : true,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    audit.record.mockReset();
    txMembers.createQueryBuilder.mockReset();
    charges.createQueryBuilder.mockReset();
    payments.createQueryBuilder.mockReset();
    modules.isEnabled.mockResolvedValue(true);
    people.exists.mockResolvedValue(true);
    memberModalities.find.mockResolvedValue([]);
    memberModalities.createQueryBuilder.mockReturnValue(mockQb({ getRawMany: [] }));
    modalitiesRepo.find.mockResolvedValue([]);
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
      people as never,
      reminderLogs as never,
      auditLogs as never,
      memberModalities as never,
      modalitiesRepo as never,
      billingAutomation as never,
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
      expect(audit.record).not.toHaveBeenCalled();
    });

    it("audits MEMBER_UPDATED with field names, status and plan ids — never personal values", async () => {
      members.findOneBy.mockResolvedValue(existing());
      await service.patch(
        "m1",
        { status: MemberStatus.PAUSED, email: "rui@example.com", phone: "912000000" },
        { id: "admin-1", role: "ADMIN" },
      );
      expect(audit.record).toHaveBeenCalledTimes(1);
      const entry = audit.record.mock.calls[0][0];
      expect(entry).toMatchObject({
        actorUserId: "admin-1",
        actorRole: "ADMIN",
        action: "MEMBER_UPDATED",
        entityType: "Member",
        entityId: "m1",
        metadata: {
          fields: expect.arrayContaining(["status", "email", "phone"]),
          statusFrom: MemberStatus.ACTIVE,
          statusTo: MemberStatus.PAUSED,
        },
      });
      expect(JSON.stringify(entry)).not.toMatch(/rui@example\.com|912000000/);
    });

    it("records plan changes with the old and new plan ids", async () => {
      members.findOneBy.mockResolvedValue({ ...existing(), membershipPlanId: null });
      await service.patch("m1", { membershipPlanId: "plan-m" });
      expect(audit.record.mock.calls[0][0].metadata).toEqual({
        fields: ["membershipPlanId"],
        membershipPlanFrom: null,
        membershipPlanTo: "plan-m",
      });
    });

    it("no audit row when nothing changed (full-form resubmission)", async () => {
      members.findOneBy.mockResolvedValue(existing());
      await service.patch("m1", { fullName: "Rui", status: MemberStatus.ACTIVE });
      expect(audit.record).not.toHaveBeenCalled();
    });

    it("PAUSED then ACTIVE routes billing as a reactivation, not both registration paths", async () => {
      await service.create(
        { fullName: "Ana", isAthlete: true, status: MemberStatus.PAUSED },
        { id: "u1" },
      );
      expect(billingAutomation.ensureAthleteOnCreate).toHaveBeenCalled();
      expect(billingAutomation.ensureBillingForActiveAthlete).not.toHaveBeenCalled();

      members.findOneBy.mockResolvedValue({
        id: "m1",
        fullName: "Ana",
        isAthlete: true,
        isMember: false,
        status: MemberStatus.PAUSED,
        trainingPlanId: null,
        membershipPlanId: null,
      });
      await service.patch("m1", { status: MemberStatus.ACTIVE }, { id: "u1", role: "ADMIN" });
      expect(billingAutomation.ensureBillingForActiveAthlete).toHaveBeenCalledWith(
        "m1",
        { reactivating: true },
        txManager,
        { id: "u1", role: "ADMIN" },
      );
      expect(billingAutomation.ensureRegistrationIfReactivate).not.toHaveBeenCalled();
      expect(billingAutomation.ensureAthleteOnCreate).toHaveBeenCalledTimes(1);
    });

    it("isAthlete and ACTIVE in the same edit uses a single billing path", async () => {
      members.findOneBy.mockResolvedValue({
        id: "m1",
        fullName: "Ana",
        isAthlete: false,
        isMember: true,
        status: MemberStatus.PAUSED,
        memberNumber: "7",
        trainingPlanId: null,
        membershipPlanId: "plan-m",
      });
      await service.patch(
        "m1",
        { isAthlete: true, status: MemberStatus.ACTIVE },
        { id: "u1", role: "ADMIN" },
      );
      expect(billingAutomation.ensureBillingForActiveAthlete).toHaveBeenCalledWith(
        "m1",
        { reactivating: true },
        txManager,
        { id: "u1", role: "ADMIN" },
      );
      expect(billingAutomation.ensureAthleteOnCreate).not.toHaveBeenCalled();
      expect(billingAutomation.ensureRegistrationIfReactivate).not.toHaveBeenCalled();
    });

    it("a failed audit write does not fail the saved change", async () => {
      members.findOneBy.mockResolvedValue(existing());
      audit.record.mockRejectedValueOnce(new Error("db down"));
      await expect(service.patch("m1", { notes: "x" })).resolves.toMatchObject({ notes: "x" });
    });
  });

  describe("remove (single transaction, member row locked)", () => {
    function lockMember(row: unknown) {
      const qb = mockQb({ getOne: row });
      txMembers.createQueryBuilder.mockReturnValue(qb);
      return qb;
    }

    it("archives to LEFT when billing history exists", async () => {
      const qb = lockMember({ id: "m1", isAthlete: true, isMember: false, status: MemberStatus.ACTIVE });
      txCharges.count.mockResolvedValue(2);
      txPayments.count.mockResolvedValue(0);
      const res = await service.remove("m1");
      expect(qb.setLock).toHaveBeenCalledWith("pessimistic_write");
      expect(dataSource.transaction).toHaveBeenCalled();
      expect(res).toMatchObject({ status: MemberStatus.LEFT });
      expect(txMembers.save).toHaveBeenCalledWith(expect.objectContaining({ status: MemberStatus.LEFT }));
      expect(txMembers.delete).not.toHaveBeenCalled();
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "MEMBER_ARCHIVED",
          entityId: "m1",
          metadata: { statusFrom: MemberStatus.ACTIVE, statusTo: MemberStatus.LEFT },
        }),
      );
    });

    it("archiving an already-LEFT member writes no audit row", async () => {
      lockMember({ id: "m1", isAthlete: true, isMember: false, status: MemberStatus.LEFT });
      txCharges.count.mockResolvedValue(1);
      txPayments.count.mockResolvedValue(0);
      await service.remove("m1");
      expect(audit.record).not.toHaveBeenCalled();
    });

    it("deletes when there is no billing history (counts read inside the transaction)", async () => {
      lockMember({ id: "m1", isAthlete: true, isMember: false });
      txCharges.count.mockResolvedValue(0);
      txPayments.count.mockResolvedValue(0);
      await expect(service.remove("m1")).resolves.toEqual({ ok: true });
      expect(txMembers.delete).toHaveBeenCalledWith({ id: "m1" });
      // Never through the non-transactional repositories.
      expect(charges.count).not.toHaveBeenCalled();
      expect(members.remove).not.toHaveBeenCalled();
    });

    it("404 when the member does not exist", async () => {
      lockMember(null);
      await expect(service.remove("x")).rejects.toBeInstanceOf(NotFoundException);
    });

    it("404 for an athlete-only member while «payments» is off", async () => {
      flags(false, true);
      lockMember({ id: "m1", isAthlete: true, isMember: false });
      await expect(service.remove("m1")).rejects.toBeInstanceOf(NotFoundException);
      expect(txMembers.delete).not.toHaveBeenCalled();
      expect(txMembers.save).not.toHaveBeenCalled();
    });
  });

  describe("module flags on single-record endpoints (H3)", () => {
    const athleteOnly = () => ({
      id: "m1",
      fullName: "Ana",
      isAthlete: true,
      isMember: false,
      memberNumber: null,
      trainingPlanId: "plan-t",
      membershipPlanId: null,
      personId: null,
      status: MemberStatus.ACTIVE,
    });
    const both = () => ({
      ...athleteOnly(),
      isMember: true,
      memberNumber: "7",
      membershipPlanId: "plan-m",
    });

    function stubGetQueries() {
      plans.find.mockResolvedValue([trainingPlan, membershipPlan]);
      charges.createQueryBuilder.mockReturnValue(mockQb({ getRawMany: [] }));
      charges.find.mockResolvedValue([]);
      const paymentsQb = mockQb({ getMany: [] });
      payments.createQueryBuilder.mockReturnValue(paymentsQb);
      return paymentsQb;
    }

    it("get: 404 for an athlete-only member while «payments» is off", async () => {
      flags(false, true);
      members.findOneBy.mockResolvedValue(athleteOnly());
      await expect(service.get("m1")).rejects.toBeInstanceOf(NotFoundException);
      expect(charges.find).not.toHaveBeenCalled();
    });

    it("get: 404 for a member-only profile while «membership» is off", async () => {
      flags(true, false);
      members.findOneBy.mockResolvedValue({ ...athleteOnly(), isAthlete: false, isMember: true });
      await expect(service.get("m1")).rejects.toBeInstanceOf(NotFoundException);
    });

    it("get: for a both-profile member with «payments» off, history is MEMBERSHIP-only", async () => {
      flags(false, true);
      members.findOneBy.mockResolvedValue(both());
      const paymentsQb = stubGetQueries();
      const overdueQb = mockQb({ getRawMany: [] });
      charges.createQueryBuilder.mockReturnValue(overdueQb);
      await service.get("m1");
      expect(charges.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            memberId: "m1",
            kind: expect.objectContaining({ _value: [ChargeKind.MEMBERSHIP] }),
          }),
        }),
      );
      expect(paymentsQb.andWhere).toHaveBeenCalledWith("c.kind IN (:...kinds)", {
        kinds: [ChargeKind.MEMBERSHIP],
      });
      expect(overdueQb.andWhere).toHaveBeenCalledWith("c.kind IN (:...kinds)", {
        kinds: [ChargeKind.MEMBERSHIP],
      });
    });

    it("get: both modules on → both kinds", async () => {
      members.findOneBy.mockResolvedValue(both());
      const paymentsQb = stubGetQueries();
      await service.get("m1");
      expect(paymentsQb.andWhere).toHaveBeenCalledWith("c.kind IN (:...kinds)", {
        kinds: [ChargeKind.REGISTRATION, ChargeKind.MONTHLY, ChargeKind.MEMBERSHIP],
      });
    });

    it("get: recentPayments is an array, openDebtCents is the debt number", async () => {
      members.findOneBy.mockResolvedValue(both());
      plans.find.mockResolvedValue([trainingPlan, membershipPlan]);
      const recentCharge = {
        id: "c1",
        memberId: "m1",
        kind: ChargeKind.MONTHLY,
        amountCents: 3000,
        status: "PENDING",
      };
      const recentPayment = {
        id: "p1",
        memberId: "m1",
        chargeId: "c1",
        amountCents: 1500,
        method: "CASH",
        paidAt: new Date("2026-01-15T10:00:00.000Z"),
      };
      charges.find.mockResolvedValue([recentCharge]);
      charges.createQueryBuilder.mockReturnValue(
        mockQb({ getRawMany: [], getRawOne: { sum: "1500" } }),
      );
      payments.createQueryBuilder.mockReturnValue(mockQb({ getMany: [recentPayment] }));

      const detail = await service.get("m1");

      expect(Array.isArray(detail.recentCharges)).toBe(true);
      expect(detail.recentCharges).toEqual([recentCharge]);
      expect(Array.isArray(detail.recentPayments)).toBe(true);
      expect(detail.recentPayments).toEqual([recentPayment]);
      expect(typeof detail.openDebtCents).toBe("number");
      expect(detail.openDebtCents).toBe(1500);
    });

    it("patch: 404 for an athlete-only member while «payments» is off", async () => {
      flags(false, true);
      members.findOneBy.mockResolvedValue(athleteOnly());
      await expect(service.patch("m1", { notes: "x" })).rejects.toBeInstanceOf(NotFoundException);
      expect(members.save).not.toHaveBeenCalled();
    });

    it.each([
      ["trainingPlanId", { trainingPlanId: null }],
      ["isAthlete", { isAthlete: false }],
    ])("patch: 403 changing athlete field %s while «payments» is off", async (_f, body) => {
      flags(false, true);
      members.findOneBy.mockResolvedValue(both());
      await expect(service.patch("m1", body as never)).rejects.toBeInstanceOf(ForbiddenException);
      expect(members.save).not.toHaveBeenCalled();
    });

    it.each([
      ["membershipPlanId", { membershipPlanId: null }],
      ["memberNumber", { memberNumber: "99" }],
      ["isMember", { isMember: false }],
    ])("patch: 403 changing member field %s while «membership» is off", async (_f, body) => {
      flags(true, false);
      members.findOneBy.mockResolvedValue(both());
      await expect(service.patch("m1", body as never)).rejects.toBeInstanceOf(ForbiddenException);
      expect(members.save).not.toHaveBeenCalled();
    });

    it("patch: resending unchanged values is not a change (full forms keep working)", async () => {
      flags(false, true);
      members.findOneBy.mockResolvedValue(both());
      await expect(
        service.patch("m1", { isAthlete: true, trainingPlanId: "plan-t", notes: "ok" }),
      ).resolves.toMatchObject({ notes: "ok" });
    });

    it("patch: shared fields stay editable when only one module is on", async () => {
      flags(true, false);
      members.findOneBy.mockResolvedValue(both());
      await expect(service.patch("m1", { phone: "912345678" })).resolves.toMatchObject({
        phone: "912345678",
      });
    });
  });

  describe("M5 — plan and person validation", () => {
    it("400 when assigning an inactive plan", async () => {
      plans.findOneBy.mockResolvedValue({ ...trainingPlan, active: false });
      await expect(
        service.create({ fullName: "Ana", isAthlete: true, trainingPlanId: "plan-t" }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(members.save).not.toHaveBeenCalled();
    });

    it("an existing member keeps an inactive plan when the plan is not being changed", async () => {
      plans.findOneBy.mockResolvedValue({ ...trainingPlan, active: false });
      members.findOneBy.mockResolvedValue({
        id: "m1",
        fullName: "Rui",
        isAthlete: true,
        isMember: false,
        trainingPlanId: "plan-t",
        membershipPlanId: null,
      });
      await expect(service.patch("m1", { notes: "ok" })).resolves.toMatchObject({ notes: "ok" });
    });

    it("400 (not a 500 FK error) for an unknown personId on create", async () => {
      people.exists.mockResolvedValue(false);
      await expect(
        service.create({ fullName: "Ana", isAthlete: true, personId: "nope" }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(members.save).not.toHaveBeenCalled();
    });

    it("400 for an unknown personId on patch; valid ids pass", async () => {
      members.findOneBy.mockResolvedValue({ id: "m1", fullName: "Rui", isAthlete: true, isMember: false, personId: null });
      people.exists.mockResolvedValueOnce(false);
      await expect(service.patch("m1", { personId: "nope" })).rejects.toBeInstanceOf(BadRequestException);
      people.exists.mockResolvedValueOnce(true);
      await expect(service.patch("m1", { personId: "p1" })).resolves.toMatchObject({ personId: "p1" });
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

    it("filters pagantes and em falta and reports the period status", async () => {
      const row = { id: "m1", fullName: "Ana", isAthlete: true, isMember: false, trainingPlanId: null, membershipPlanId: null };
      const qb = mockQb({ getManyAndCount: [[row], 1] });
      members.createQueryBuilder.mockReturnValue(qb);
      plans.find.mockResolvedValue([]);
      charges.createQueryBuilder.mockReturnValue(
        mockQb({
          getRawMany: [
            {
              memberId: "m1",
              total: "1",
              paid: "1",
              pending: "0",
              partial: "0",
              waived: "0",
              overdue: "0",
              amountCents: "3000",
              count: "0",
            },
          ],
        }),
      );
      memberModalities.createQueryBuilder.mockReturnValue(
        mockQb({ getRawMany: [{ memberId: "m1", id: "mod1", name: "Boxe", slug: "boxe" }] }),
      );

      const paid = await service.list({ type: "athlete", paymentStatus: "paid", period: "2026-12" });
      expect(paid.items[0]).toMatchObject({
        periodPaymentStatus: "PAID",
        periodAmountCents: 3000,
        modalities: [{ name: "Boxe" }],
      });
      const sql = qb.andWhere.mock.calls.map((c) => String(c[0])).join(" ");
      expect(sql).toMatch(/status = 'PAID'/);
      expect(sql).toMatch(/REGISTRATION/);

      await service.list({ type: "athlete", paymentStatus: "unpaid", period: "2026-12" });
      const unpaidSql = qb.andWhere.mock.calls.map((c) => String(c[0])).join(" ");
      expect(unpaidSql).toMatch(/PENDING/);
      await expect(service.list({ paymentStatus: "maybe" })).rejects.toBeInstanceOf(BadRequestException);
    });

    it("Pagam and Em falta ignore registration debt when payments is off", async () => {
      flags(false, true);
      const row = {
        id: "m1",
        fullName: "Ana",
        isAthlete: false,
        isMember: true,
        trainingPlanId: null,
        membershipPlanId: null,
      };
      const qb = mockQb({ getManyAndCount: [[row], 1] });
      members.createQueryBuilder.mockReturnValue(qb);
      plans.find.mockResolvedValue([]);
      charges.createQueryBuilder.mockReturnValue(mockQb({ getRawMany: [] }));
      await service.list({ type: "member", paymentStatus: "paid", period: "2026-12" });
      expect(qb.andWhere.mock.calls.map((c) => String(c[0])).join(" ")).not.toMatch(/REGISTRATION/);
      await service.list({ type: "member", paymentStatus: "unpaid", period: "2026-12" });
      expect(qb.andWhere.mock.calls.map((c) => String(c[0])).join(" ")).not.toMatch(/REGISTRATION/);
    });
  });

  describe("modalities and citizen card", () => {
    it("list rows never carry the citizen card number or the address", async () => {
      const row = {
        id: "m1",
        fullName: "Ana",
        isAthlete: true,
        isMember: false,
        trainingPlanId: null,
        membershipPlanId: null,
        address: "Rua A, 1",
        citizenCardNumber: "12345678",
      };
      members.createQueryBuilder.mockReturnValue(mockQb({ getManyAndCount: [[row], 1] }));
      plans.find.mockResolvedValue([]);
      charges.createQueryBuilder.mockReturnValue(mockQb({ getRawMany: [] }));
      const res = await service.list({ type: "athlete" });
      expect(res.items[0]).toMatchObject({ id: "m1", fullName: "Ana" });
      expect(res.items[0]).not.toHaveProperty("citizenCardNumber");
      expect(res.items[0]).not.toHaveProperty("address");
      expect(JSON.stringify(res)).not.toContain("12345678");
      expect(JSON.stringify(res)).not.toContain("Rua A");
    });

    it("the single-member detail still returns them", async () => {
      members.findOneBy.mockResolvedValue({
        id: "m1",
        fullName: "Ana",
        isAthlete: true,
        isMember: false,
        status: MemberStatus.ACTIVE,
        trainingPlanId: null,
        membershipPlanId: null,
        address: "Rua A, 1",
        citizenCardNumber: "12345678",
      });
      plans.find.mockResolvedValue([]);
      charges.find.mockResolvedValue([]);
      charges.createQueryBuilder.mockReturnValue(mockQb({ getRawMany: [] }));
      payments.createQueryBuilder.mockReturnValue(mockQb({ getMany: [] }));
      const detail = await service.get("m1");
      expect(detail).toMatchObject({ address: "Rua A, 1", citizenCardNumber: "12345678" });
    });

    it("create saves the member and its modalities in one transaction", async () => {
      modalitiesRepo.find.mockResolvedValue([{ id: "mod-b" }]);
      memberModalities.save.mockRejectedValueOnce(new Error("insert failed"));
      await expect(
        service.create({ fullName: "Ana", isAthlete: true, trainingPlanId: "plan-t", modalityIds: ["mod-b"] }),
      ).rejects.toThrow("insert failed");
      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
      expect(txManager.withRepository).toHaveBeenCalledWith(members);
      expect(txManager.withRepository).toHaveBeenCalledWith(memberModalities);
    });

    it("patch saves the member and its modalities in one transaction", async () => {
      members.findOneBy.mockResolvedValue({
        id: "m1",
        fullName: "Ana",
        isAthlete: true,
        isMember: false,
        status: MemberStatus.ACTIVE,
        trainingPlanId: "plan-t",
        membershipPlanId: null,
      });
      modalitiesRepo.find.mockResolvedValue([{ id: "mod-b" }]);
      await service.patch("m1", { modalityIds: ["mod-b"] }, { id: "u1", role: "ADMIN" });
      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
      expect(txManager.withRepository).toHaveBeenCalledWith(memberModalities);
    });

    it("stores optional ficha fields and enrols several modalities", async () => {
      modalitiesRepo.find.mockResolvedValue([{ id: "mod-b" }, { id: "mod-k" }]);
      const saved = await service.create({
        fullName: "Ana",
        isAthlete: true,
        trainingPlanId: "plan-t",
        address: "Rua A",
        citizenCardNumber: "12345678",
        photoKey: "members/photo.jpg",
        modalityIds: ["mod-b", "mod-k"],
      });
      expect(saved).toMatchObject({
        address: "Rua A",
        citizenCardNumber: "12345678",
        photoKey: "members/photo.jpg",
      });
      expect(memberModalities.save).toHaveBeenCalled();
      expect(JSON.stringify(audit.record.mock.calls)).not.toContain("12345678");
    });

    it("does not write the citizen card number into the audit trail", async () => {
      members.findOneBy.mockResolvedValue({
        id: "m1",
        fullName: "Ana",
        isAthlete: true,
        isMember: false,
        status: MemberStatus.ACTIVE,
        trainingPlanId: "plan-t",
        membershipPlanId: null,
        citizenCardNumber: null,
        address: null,
      });
      await service.patch("m1", { citizenCardNumber: "999888777", fullName: "Ana Costa" }, { id: "u1", role: "ADMIN" });
      const payloads = JSON.stringify(audit.record.mock.calls);
      expect(payloads).not.toContain("999888777");
      expect(payloads).not.toContain("citizenCardNumber");
    });
  });

  describe("export", () => {
    it("builds a formula-safe CSV and a PDF without the citizen card", async () => {
      const row = {
        id: "m1",
        fullName: "=cmd",
        memberNumber: "7",
        isAthlete: true,
        isMember: false,
        citizenCardNumber: "12345678",
        trainingPlanId: "plan-t",
        membershipPlanId: null,
        email: "secret@example.com",
      };
      members.createQueryBuilder.mockReturnValue(mockQb({ getMany: [row] }));
      plans.find.mockResolvedValue([trainingPlan]);
      charges.createQueryBuilder.mockReturnValue(
        mockQb({
          getRawMany: [
            {
              memberId: "m1",
              total: "1",
              paid: "0",
              pending: "1",
              partial: "0",
              waived: "0",
              overdue: "1",
              amountCents: "3000",
              count: "0",
            },
          ],
        }),
      );
      memberModalities.createQueryBuilder.mockReturnValue(
        mockQb({ getRawMany: [{ memberId: "m1", id: "mod1", name: "Kickboxing", slug: "kickboxing" }] }),
      );

      const csv = await service.exportMembers(
        { format: "csv", type: "athlete", paymentStatus: "unpaid", period: "2026-12" },
        { id: "u1", role: "ADMIN" },
      );
      expect(csv.filename).toBe("atletas-em-falta-2026-12.csv");
      const text = csv.buffer.toString("utf8");
      expect(text).toContain("N.º Sócio");
      expect(text).toContain("Em falta");
      expect(text).toContain("Kickboxing");
      expect(text).not.toContain("12345678");
      expect(text).toContain("'=cmd");

      const pdf = await service.exportMembers({
        format: "pdf",
        type: "athlete",
        paymentStatus: "paid",
        period: "2026-12",
      });
      expect(pdf.filename).toBe("atletas-pagantes-2026-12.pdf");
      expect(pdf.contentType).toContain("pdf");
      expect(pdf.buffer.subarray(0, 5).toString("utf8")).toBe("%PDF-");
      expect(pdf.buffer.toString("latin1")).not.toContain("12345678");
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
