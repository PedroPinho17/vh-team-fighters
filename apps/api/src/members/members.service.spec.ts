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
  ChargeStatus,
  ChargeWaiverReason,
  Member,
  MemberModality,
  MemberStatus,
  Notification,
  NotificationRecipient,
  Payment,
  ChargeKind,
  PlanKind,
} from "@vh/database";
import * as billingUtils from "../billing/billing.utils";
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
  const charges = { count: vi.fn(), find: vi.fn(), findOne: vi.fn(), createQueryBuilder: vi.fn() };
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
    ensureAthleteOnCreate: vi.fn(async () => ({ registration: "created", monthly: "created" })),
    recomputeCurrentMonthly: vi.fn(async () => 0),
    ensureBillingForActiveAthlete: vi.fn(async () => undefined),
    suggestedMonthlyForModalities: vi.fn(async () => ({
      suggestedAmountCents: 3000,
      primaryGroupId: "pg",
      groupIds: ["pg"],
      missingPriceGroup: false,
    })),
    getSettings: vi.fn(async () => ({ registrationFeeCents: 2500, prorateFirstMonth: false })),
  };
  // Transactional repositories used by remove() / removePermanently().
  const txMembers = { createQueryBuilder: vi.fn(), save: vi.fn(async (x) => x), delete: vi.fn() };
  const txCharges = { count: vi.fn(), delete: vi.fn() };
  const txPayments = { count: vi.fn(), delete: vi.fn() };
  const txModalities = { count: vi.fn(), delete: vi.fn() };
  const txRecipients = { count: vi.fn(), delete: vi.fn() };
  const txNotifications = {
    createQueryBuilder: vi.fn(),
    save: vi.fn(async (x: unknown) => x),
  };
  const txManager = {
    create: vi.fn((_entity: unknown, x: unknown) => x),
    save: vi.fn(async (x: object) => ({ id: "m-conv", ...x })),
    update: vi.fn(),
    // Binds the injected repositories to the transaction (identity in unit tests).
    withRepository: vi.fn((repo: unknown) => repo),
    getRepository: vi.fn((entity: unknown) => {
      if (entity === Member) return txMembers;
      if (entity === Charge) return txCharges;
      if (entity === Payment) return txPayments;
      if (entity === MemberModality) return txModalities;
      if (entity === NotificationRecipient) return txRecipients;
      if (entity === Notification) return txNotifications;
      return undefined;
    }),
  };
  const dataSource = { transaction: vi.fn(async (cb: (m: unknown) => unknown) => cb(txManager)) };
  const modules = { isEnabled: vi.fn() };
  const audit = { record: vi.fn() };
  const media = { tryDeleteMemberPhoto: vi.fn(async () => undefined) };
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
    modalitiesRepo.find.mockImplementation(async ({ where }: { where: { id: { _value: string[] } } }) =>
      (where?.id?._value ?? []).filter((id) => id.startsWith("mod-")).map((id) => ({ id })),
    );
    // No existing member with the same email / phone unless a test says otherwise.
    members.createQueryBuilder.mockReturnValue(mockQb({ getMany: [] }));
    charges.findOne.mockResolvedValue(null);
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
      media as never,
      { sendAthleteWelcome: vi.fn() } as never,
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

    it("an athlete needs at least one modality", async () => {
      await expect(service.create({ fullName: "Ana", isAthlete: true })).rejects.toThrow(
        "Escolhe pelo menos uma modalidade.",
      );
      await expect(
        service.create({ fullName: "Ana", isAthlete: true, modalityIds: [] }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(members.save).not.toHaveBeenCalled();
    });

    it("membershipPlanId must be a MEMBERSHIP plan", async () => {
      await expect(
        service.create({ fullName: "Ana", isMember: true, membershipPlanId: "plan-t" }),
      ).rejects.toThrow(/MEMBERSHIP/);
    });

    it("unknown plan → 400", async () => {
      await expect(
        service.create({ fullName: "Ana", isMember: true, membershipPlanId: "ghost" }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("clears memberNumber and membership plan when not a member", async () => {
      const saved = await service.create({
        fullName: " Ana ",
        isAthlete: true,
        isMember: false,
        memberNumber: "42",
        membershipPlanId: "plan-m",
        modalityIds: ["mod-boxe"],
      });
      expect(saved).toMatchObject({
        fullName: "Ana",
        memberNumber: null,
        membershipPlanId: null,
        // Athletes never get a (deprecated) training plan.
        trainingPlanId: null,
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

    it("dates the exit on PAUSED, keeps it on LEFT and clears it when back to ACTIVE", async () => {
      const row = { ...existing(), leftAt: null as string | null };
      members.findOneBy.mockResolvedValue(row);
      await service.patch("m1", { status: MemberStatus.PAUSED });
      expect(row.leftAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      row.leftAt = "2026-01-15";
      await service.patch("m1", { status: MemberStatus.LEFT });
      expect(row.leftAt).toBe("2026-01-15");
      await service.patch("m1", { status: MemberStatus.ACTIVE });
      expect(row.leftAt).toBeNull();
      // The exit date is not a field change in the audit trail.
      for (const [entry] of audit.record.mock.calls) {
        expect(entry.metadata.fields).not.toContain("leftAt");
      }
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
        { fullName: "Ana", isAthlete: true, status: MemberStatus.PAUSED, modalityIds: ["mod-boxe"] },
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
      expect(billingAutomation.ensureAthleteOnCreate).toHaveBeenCalledTimes(1);
    });

    it("a sócio who becomes an athlete (and ACTIVE) in one edit is not a return: registration path", async () => {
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
      expect(billingAutomation.ensureBillingForActiveAthlete).toHaveBeenCalledTimes(1);
      expect(billingAutomation.ensureBillingForActiveAthlete).toHaveBeenCalledWith(
        "m1",
        { reactivating: false },
        txManager,
        { id: "u1", role: "ADMIN" },
      );
      expect(billingAutomation.ensureAthleteOnCreate).not.toHaveBeenCalled();
    });

    it("changing modalities mid-month does not recompute this month's charge", async () => {
      members.findOneBy.mockResolvedValue(existing());
      await service.patch("m1", { modalityIds: ["mod-boxe", "mod-bjj"] });
      expect(memberModalities.save).toHaveBeenCalled();
      expect(billingAutomation.recomputeCurrentMonthly).not.toHaveBeenCalled();
      expect(billingAutomation.ensureBillingForActiveAthlete).not.toHaveBeenCalled();
    });

    it("an athlete cannot be left without modalities", async () => {
      members.findOneBy.mockResolvedValue(existing());
      await expect(service.patch("m1", { modalityIds: [] })).rejects.toThrow(
        "Escolhe pelo menos uma modalidade.",
      );
    });

    it.each([MemberStatus.PAUSED, MemberStatus.LEFT])(
      "pausing or leaving (→ %s) creates no charge",
      async (status) => {
        members.findOneBy.mockResolvedValue(existing());
        await service.patch("m1", { status });
        expect(billingAutomation.ensureBillingForActiveAthlete).not.toHaveBeenCalled();
        expect(billingAutomation.ensureAthleteOnCreate).not.toHaveBeenCalled();
      },
    );

    it("reactivating from a public request links it and marks it HANDLED", async () => {
      members.findOneBy.mockImplementation(async (where: { id?: string; enrollmentId?: string }) =>
        where.id === "m1" ? { ...existing(), status: MemberStatus.LEFT, enrollmentId: null } : null,
      );
      enrollments.findOneBy.mockResolvedValue({ id: "e1", erasedAt: null });
      const saved = await service.patch(
        "m1",
        { status: MemberStatus.ACTIVE, enrollmentId: "e1" },
        { id: "u1", role: "ADMIN" },
      );
      expect(saved).toMatchObject({ enrollmentId: "e1", status: MemberStatus.ACTIVE });
      expect(txManager.update).toHaveBeenCalledWith(Enrollment, { id: "e1" }, { status: EnrollmentStatus.HANDLED });
      expect(billingAutomation.ensureBillingForActiveAthlete).toHaveBeenCalledWith(
        "m1",
        { reactivating: true },
        txManager,
        { id: "u1", role: "ADMIN" },
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "ENROLLMENT_CONVERTED",
          metadata: { enrollmentId: "e1", reactivated: true },
        }),
      );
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
      // The exit date is today in Lisbon (YYYY-MM-DD), for «Saídas por mês».
      expect(txMembers.save).toHaveBeenCalledWith(
        expect.objectContaining({ status: MemberStatus.LEFT, leftAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }),
      );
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

  describe("removePermanently (archived athletes, SUPER_ADMIN path)", () => {
    function lockMember(row: unknown) {
      const qb = mockQb({ getOne: row });
      txMembers.createQueryBuilder.mockReturnValue(qb);
      return qb;
    }

    function readyCounts(opts?: {
      payments?: number;
      charges?: number;
      modalities?: number;
      recipients?: number;
    }) {
      txPayments.count.mockResolvedValue(opts?.payments ?? 1);
      txCharges.count.mockResolvedValue(opts?.charges ?? 2);
      txModalities.count.mockResolvedValue(opts?.modalities ?? 1);
      txRecipients.count.mockResolvedValue(opts?.recipients ?? 0);
      txNotifications.createQueryBuilder.mockReturnValue(mockQb({ getMany: [] }));
      txPayments.delete.mockResolvedValue({ affected: opts?.payments ?? 1 });
      txCharges.delete.mockResolvedValue({ affected: opts?.charges ?? 2 });
      txModalities.delete.mockResolvedValue({ affected: opts?.modalities ?? 1 });
      txRecipients.delete.mockResolvedValue({ affected: 0 });
      txMembers.delete.mockResolvedValue({ affected: 1 });
    }

    it("409 when the athlete is still active", async () => {
      lockMember({
        id: "m1",
        fullName: "Ana Teste",
        status: MemberStatus.ACTIVE,
        isAthlete: true,
        isMember: false,
        photoKey: null,
      });
      await expect(
        service.removePermanently("m1", { confirmName: "Ana Teste" }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(txMembers.delete).not.toHaveBeenCalled();
    });

    it("400 when the confirm name does not match", async () => {
      lockMember({
        id: "m1",
        fullName: "Ana Teste",
        status: MemberStatus.LEFT,
        isAthlete: true,
        isMember: false,
        photoKey: null,
      });
      await expect(
        service.removePermanently("m1", { confirmName: "Outro Nome" }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(txMembers.delete).not.toHaveBeenCalled();
    });

    it("deletes charges, payments and the member; removes the photo after commit", async () => {
      lockMember({
        id: "m1",
        fullName: "Ana Teste",
        status: MemberStatus.LEFT,
        isAthlete: true,
        isMember: false,
        photoKey: "members/ana.jpg",
      });
      readyCounts({ payments: 2, charges: 3, modalities: 1, recipients: 1 });
      txRecipients.count.mockResolvedValue(1);
      txRecipients.delete.mockResolvedValue({ affected: 1 });

      const res = await service.removePermanently(
        "m1",
        { confirmName: " Ana Teste " },
        { id: "u-super", role: "SUPER_ADMIN" },
      );

      expect(res).toMatchObject({
        ok: true,
        fullName: "Ana Teste",
        payments: 2,
        charges: 3,
        modalities: 1,
        notificationRecipients: 1,
      });
      expect(txPayments.delete).toHaveBeenCalledWith({ memberId: "m1" });
      expect(txCharges.delete).toHaveBeenCalledWith({ memberId: "m1" });
      expect(txModalities.delete).toHaveBeenCalledWith({ memberId: "m1" });
      expect(txRecipients.delete).toHaveBeenCalledWith({ memberId: "m1" });
      expect(txMembers.delete).toHaveBeenCalledWith({ id: "m1" });
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "MEMBER_PERMANENTLY_DELETED",
          entityId: "m1",
          metadata: expect.objectContaining({ fullName: "Ana Teste", payments: 2, charges: 3 }),
        }),
        txManager,
      );
      expect(media.tryDeleteMemberPhoto).toHaveBeenCalledWith("members/ana.jpg");
    });

    it("rolls back when a dependent delete fails (transaction throws)", async () => {
      lockMember({
        id: "m1",
        fullName: "Ana Teste",
        status: MemberStatus.LEFT,
        isAthlete: true,
        isMember: false,
        photoKey: null,
      });
      readyCounts();
      txCharges.delete.mockRejectedValueOnce(new Error("fk boom"));
      await expect(
        service.removePermanently("m1", { confirmName: "Ana Teste" }),
      ).rejects.toThrow("fk boom");
      expect(media.tryDeleteMemberPhoto).not.toHaveBeenCalled();
    });

    it("does not touch other members (delete is by id only)", async () => {
      lockMember({
        id: "m1",
        fullName: "Ana Teste",
        status: MemberStatus.LEFT,
        isAthlete: true,
        isMember: false,
        photoKey: null,
      });
      readyCounts({ payments: 0, charges: 0, modalities: 0, recipients: 0 });
      await service.removePermanently("m1", { confirmName: "Ana Teste" });
      expect(txMembers.delete).toHaveBeenCalledWith({ id: "m1" });
      expect(txMembers.delete).toHaveBeenCalledTimes(1);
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
      monthlyFeeCents: null,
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
      ["monthlyFeeCents", { monthlyFeeCents: 4000 }],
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
        service.patch("m1", { isAthlete: true, monthlyFeeCents: null, notes: "ok" }),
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
      plans.findOneBy.mockResolvedValue({ ...membershipPlan, active: false });
      await expect(
        service.create({ fullName: "Ana", isMember: true, membershipPlanId: "plan-m" }),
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
      expect(res.items[0]).toMatchObject({ id: "m1", overdueCount: 2, membershipPlan: null });
      // The deprecated training plan never reaches the admin UI.
      expect(res.items[0]).not.toHaveProperty("trainingPlan");
      expect(res.items[0]).not.toHaveProperty("trainingPlanId");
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
        service.create({ fullName: "Ana", isAthlete: true, modalityIds: ["mod-b"] }),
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

  describe("«Novo atleta» (create with registration, duplicates and requests)", () => {
    const athlete = { fullName: "João Costa", isAthlete: true, modalityIds: ["mod-boxe"] };

    it.each([
      [undefined, { mode: "CHARGE", amountCents: null }],
      [{ mode: "CHARGE" as const, amountCents: 2000 }, { mode: "CHARGE", amountCents: 2000 }],
      [{ mode: "LEGACY" as const }, { mode: "LEGACY" }],
      [{ mode: "EXEMPT" as const, reason: "  Filho de treinador " }, { mode: "EXEMPT", reason: "Filho de treinador" }],
    ])("registration %j → billing option %j, inside the same transaction", async (registration, option) => {
      const res = await service.create({ ...athlete, registration }, { id: "u1", role: "ADMIN" });
      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
      expect(billingAutomation.ensureAthleteOnCreate).toHaveBeenCalledWith(
        "m-new",
        txManager,
        { id: "u1", role: "ADMIN" },
        option,
      );
      expect(res.billing).toEqual({ paymentsEnabled: true, registration: "created", monthly: "created" });
    });

    it("«Isenta» needs a reason", async () => {
      await expect(
        service.create({ ...athlete, registration: { mode: "EXEMPT", reason: "  " } }),
      ).rejects.toThrow("Indica o motivo da isenção da inscrição.");
      expect(members.save).not.toHaveBeenCalled();
    });

    it("a sócio-only record never opens athlete charges", async () => {
      await service.create({ fullName: "Rui", isMember: true, memberNumber: "9" });
      expect(billingAutomation.ensureAthleteOnCreate).not.toHaveBeenCalled();
    });

    it("modalities without a price need the monthly amount typed by the admin", async () => {
      billingAutomation.suggestedMonthlyForModalities.mockResolvedValueOnce({
        suggestedAmountCents: 0,
        primaryGroupId: null as unknown as string,
        groupIds: [],
        missingPriceGroup: true,
      });
      await expect(service.create(athlete)).rejects.toThrow(/não têm preço definido/);

      const saved = await service.create({ ...athlete, monthlyFeeCents: 2700 });
      expect(saved).toMatchObject({ monthlyFeeCents: 2700 });
    });

    it("a sócio never keeps a monthly amount", async () => {
      const saved = await service.create({
        fullName: "Rui",
        isMember: true,
        memberNumber: "9",
        monthlyFeeCents: 2700,
      });
      expect(saved).toMatchObject({ monthlyFeeCents: null });
    });

    describe("duplicates", () => {
      const existingMember = {
        id: "m-old",
        fullName: "João Costa",
        email: "Joao@Example.com ",
        phone: "+351 912 345 678",
        status: MemberStatus.LEFT,
        isAthlete: true,
        isMember: false,
      };

      it("409 with the match (name, status, how it matched) when email or phone exists", async () => {
        const qb = mockQb({ getMany: [existingMember] });
        members.createQueryBuilder.mockReturnValue(qb);
        const err = await service
          .create({ ...athlete, email: "joao@example.com", phone: "912345678" })
          .catch((e: unknown) => e);
        expect(err).toBeInstanceOf(ConflictException);
        const body = (err as ConflictException).getResponse();
        expect(body).toMatchObject({
          statusCode: 409,
          code: "DUPLICATE_MEMBER",
          message: "Já existe um atleta com este email/telefone.",
          matches: [
            {
              id: "m-old",
              fullName: "João Costa",
              status: MemberStatus.LEFT,
              matchedBy: ["email", "phone"],
            },
          ],
        });
        expect(qb.where).toHaveBeenCalledWith(expect.stringContaining("LOWER(TRIM(m.email))"), {
          dupEmail: "joao@example.com",
          dupPhone: "912345678",
        });
        expect(members.save).not.toHaveBeenCalled();
        expect(billingAutomation.ensureAthleteOnCreate).not.toHaveBeenCalled();
      });

      it("force: true creates anyway and records that it was forced", async () => {
        members.createQueryBuilder.mockReturnValue(mockQb({ getMany: [existingMember] }));
        await service.create(
          { ...athlete, email: "joao@example.com", force: true },
          { id: "u1", role: "ADMIN" },
        );
        expect(members.save).toHaveBeenCalled();
        expect(audit.record).toHaveBeenCalledWith(
          expect.objectContaining({
            action: "MEMBER_CREATED",
            metadata: expect.objectContaining({ forcedDuplicate: true }),
          }),
        );
      });

      it("no email and no phone: no lookup at all", async () => {
        await service.create(athlete);
        expect(members.createQueryBuilder).not.toHaveBeenCalled();
      });

      it("only an email match says «email»", async () => {
        members.createQueryBuilder.mockReturnValue(
          mockQb({ getMany: [{ ...existingMember, phone: "966000000" }] }),
        );
        await expect(
          service.create({ ...athlete, email: "JOAO@example.com", phone: "912345678" }),
        ).rejects.toThrow("Já existe um atleta com este email.");
      });
    });

    describe("from a public request («Converter em atleta»)", () => {
      const enrollment = { id: "e1", name: "João Costa", email: "joao@example.com", erasedAt: null };

      it("links the request, marks it HANDLED and audits the conversion", async () => {
        enrollments.findOneBy.mockResolvedValue(enrollment);
        members.findOneBy.mockResolvedValue(null);
        const res = await service.create(
          { ...athlete, enrollmentId: "e1", registration: { mode: "CHARGE" } },
          { id: "u1", role: "ADMIN" },
        );
        expect(res).toMatchObject({ enrollmentId: "e1", isAthlete: true });
        expect(txManager.update).toHaveBeenCalledWith(Enrollment, { id: "e1" }, { status: EnrollmentStatus.HANDLED });
        expect(audit.record).toHaveBeenCalledWith(
          expect.objectContaining({ action: "ENROLLMENT_CONVERTED", entityId: "m-new", metadata: { enrollmentId: "e1" } }),
        );
      });

      it("409 when the request was already converted", async () => {
        enrollments.findOneBy.mockResolvedValue(enrollment);
        members.findOneBy.mockResolvedValue({ id: "m-old", enrollmentId: "e1" });
        await expect(service.create({ ...athlete, enrollmentId: "e1" })).rejects.toThrow(
          "Este pedido de inscrição já foi convertido em atleta.",
        );
        expect(members.save).not.toHaveBeenCalled();
      });

      it("a concurrent conversion hitting the unique index is a 409 in pt-PT", async () => {
        enrollments.findOneBy.mockResolvedValue(enrollment);
        members.findOneBy.mockResolvedValue(null);
        members.save.mockRejectedValueOnce(uniqueViolation("Member_enrollmentId_key"));
        await expect(service.create({ ...athlete, enrollmentId: "e1" })).rejects.toThrow(
          /já foi convertido/,
        );
      });

      it("404 for a missing or erased request", async () => {
        enrollments.findOneBy.mockResolvedValue(null);
        await expect(service.create({ ...athlete, enrollmentId: "e1" })).rejects.toBeInstanceOf(
          NotFoundException,
        );
        enrollments.findOneBy.mockResolvedValue({ ...enrollment, erasedAt: new Date() });
        await expect(service.create({ ...athlete, enrollmentId: "e1" })).rejects.toBeInstanceOf(
          NotFoundException,
        );
      });
    });
  });

  describe("training plans (module «plans»)", () => {
    const athlete = { fullName: "Ana", isAthlete: true, modalityIds: ["mod-boxe"] };
    const plansOff = () => modules.isEnabled.mockImplementation(async (key: string) => key !== "plans");

    it("off: any plan field on create is a pt-PT 400 and nothing is saved", async () => {
      plansOff();
      for (const trainingPlanId of ["plan-t", null]) {
        await expect(service.create({ ...athlete, trainingPlanId })).rejects.toThrow(
          /módulo «Planos» está desativado/,
        );
      }
      expect(members.save).not.toHaveBeenCalled();
    });

    it("off: a plan field on patch is a 400; edits without it keep the stored plan", async () => {
      plansOff();
      members.findOneBy.mockResolvedValue({
        id: "m1",
        fullName: "Rui",
        isAthlete: true,
        isMember: false,
        trainingPlanId: "plan-t",
        status: MemberStatus.ACTIVE,
      });
      await expect(service.patch("m1", { trainingPlanId: null })).rejects.toBeInstanceOf(BadRequestException);
      const saved = await service.patch("m1", { notes: "ok" });
      expect(saved).toMatchObject({ notes: "ok", trainingPlanId: "plan-t" });
    });

    it("on: an athlete can get an active monthly training plan (no modality price needed)", async () => {
      billingAutomation.suggestedMonthlyForModalities.mockResolvedValueOnce({
        suggestedAmountCents: 0,
        primaryGroupId: "",
        groupIds: [],
        missingPriceGroup: true,
      });
      await service.create({ ...athlete, trainingPlanId: "plan-t" });
      expect(members.create).toHaveBeenCalledWith(expect.objectContaining({ trainingPlanId: "plan-t" }));
    });

    it("on: quota plans, inactive or unknown plans are refused", async () => {
      await expect(service.create({ ...athlete, trainingPlanId: "plan-m" })).rejects.toThrow(
        /plano de treino mensal/,
      );
      await expect(service.create({ ...athlete, trainingPlanId: "ghost" })).rejects.toThrow(/não encontrado/);
      plans.findOneBy.mockResolvedValueOnce({ ...trainingPlan, active: false });
      await expect(service.create({ ...athlete, trainingPlanId: "plan-t" })).rejects.toThrow(/inativo/);
    });

    it("on: a sócio-only record never keeps a training plan", async () => {
      await service.create({ fullName: "Rui", isMember: true, membershipPlanId: "plan-m", trainingPlanId: "plan-t" });
      expect(members.create).toHaveBeenCalledWith(expect.objectContaining({ trainingPlanId: null }));
    });

    it("pricing: the plan price wins over the modalities and is reported as the source", async () => {
      const res = await service.pricing("mod-boxe", "plan-t");
      expect(res).toMatchObject({ monthlyCents: 3000, feeSource: "plan", priced: true });
      plans.findOneBy.mockResolvedValueOnce({ ...trainingPlan, amountCents: 2200 });
      expect(await service.pricing("mod-boxe", "plan-t")).toMatchObject({ monthlyCents: 2200, firstMonthCents: 2200 });
      expect(await service.pricing("mod-boxe")).toMatchObject({ monthlyCents: 3000, feeSource: "modalities" });
    });

    it("pricing: a plan while the module is off is a 400", async () => {
      plansOff();
      await expect(service.pricing("mod-boxe", "plan-t")).rejects.toThrow(/módulo «Planos»/);
    });
  });

  describe("pricing (live summary)", () => {
    it("monthly price of the chosen modalities, registration fee and first payment", async () => {
      const res = await service.pricing("mod-boxe, mod-bjj");
      expect(billingAutomation.suggestedMonthlyForModalities).toHaveBeenCalledWith(["mod-boxe", "mod-bjj"]);
      expect(res).toMatchObject({
        monthlyCents: 3000,
        firstMonthCents: 3000,
        prorationRatio: null,
        priced: true,
        registrationFeeCents: 2500,
      });
      expect(res.period).toMatch(/^\d{4}-\d{2}$/);
    });

    it("prorates the first month when the setting is on", async () => {
      vi.spyOn(billingUtils, "lisbonDate").mockReturnValue({
        year: 2026,
        month: 12,
        day: 20,
        ymd: "2026-12-20",
        yearMonth: "2026-12",
        daysInMonth: 31,
      });
      billingAutomation.getSettings.mockResolvedValueOnce({ registrationFeeCents: 2500, prorateFirstMonth: true });
      const res = await service.pricing("mod-boxe");
      expect(res).toMatchObject({ period: "2026-12", monthlyCents: 3000, firstMonthCents: 1161, prorationRatio: "12/31" });
      vi.restoreAllMocks();
    });

    it("gives the ratio even without a price (a fee typed by hand is prorated too), none on day 1", async () => {
      const day = (d: number) =>
        vi.spyOn(billingUtils, "lisbonDate").mockReturnValue({
          year: 2026,
          month: 12,
          day: d,
          ymd: `2026-12-${String(d).padStart(2, "0")}`,
          yearMonth: "2026-12",
          daysInMonth: 31,
        });
      day(20);
      billingAutomation.suggestedMonthlyForModalities.mockResolvedValueOnce({ suggestedAmountCents: 0, primaryGroupId: "", groupIds: [], missingPriceGroup: true });
      billingAutomation.getSettings.mockResolvedValueOnce({ registrationFeeCents: 2500, prorateFirstMonth: true });
      expect(await service.pricing("mod-boxe")).toMatchObject({ priced: false, firstMonthCents: 0, prorationRatio: "12/31" });
      vi.restoreAllMocks();
      day(1);
      billingAutomation.getSettings.mockResolvedValueOnce({ registrationFeeCents: 2500, prorateFirstMonth: true });
      expect(await service.pricing("mod-boxe")).toMatchObject({ firstMonthCents: 3000, prorationRatio: null });
      vi.restoreAllMocks();
    });

    it("400 for an unknown modality; 403 when payments is off", async () => {
      await expect(service.pricing("ghost")).rejects.toBeInstanceOf(BadRequestException);
      modules.isEnabled.mockImplementation(async (key: string) => key !== "payments");
      await expect(service.pricing("mod-boxe")).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe("registration on the athlete detail", () => {
    function stubDetail() {
      members.findOneBy.mockResolvedValue({
        id: "m1",
        fullName: "Ana",
        isAthlete: true,
        isMember: false,
        status: MemberStatus.ACTIVE,
        membershipPlanId: null,
      });
      plans.find.mockResolvedValue([]);
      charges.find.mockResolvedValue([]);
      charges.createQueryBuilder.mockReturnValue(mockQb({ getRawMany: [] }));
    }

    it.each([
      [{ status: ChargeStatus.PAID, waiverReason: null }, { sum: "2500" }, "PAID", 0],
      [{ status: ChargeStatus.PARTIAL, waiverReason: null }, { sum: "1000" }, "OWED", 1500],
      [{ status: ChargeStatus.WAIVED, waiverReason: ChargeWaiverReason.LEGACY }, { sum: "0" }, "LEGACY", 0],
      [{ status: ChargeStatus.WAIVED, waiverReason: ChargeWaiverReason.OTHER }, { sum: "0" }, "EXEMPT", 0],
      [null, null, "NONE", 0],
    ])("charge %j → %s", async (charge, paid, status, owed) => {
      stubDetail();
      charges.findOne.mockResolvedValue(charge ? { id: "c-reg", amountCents: 2500, ...charge } : null);
      payments.createQueryBuilder.mockReturnValue(mockQb({ getMany: [], getRawOne: paid ?? { sum: "0" } }));
      const detail = await service.get("m1");
      expect(detail.registration).toMatchObject({ status, owedCents: owed });
    });
  });
});
