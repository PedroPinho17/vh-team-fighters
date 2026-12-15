import { afterEach, describe, expect, it, vi } from "vitest";
import { REACTIVATE_CONFIRM_TEXT } from "@/lib/new-athlete";
import type { MemberDetail } from "./types";
import {
  buildMemberBody,
  emptyForm,
  memberToForm,
  statusChangeConfirmText,
  todayUtc,
} from "./utils";

afterEach(() => vi.useRealTimers());

describe("statusChangeConfirmText", () => {
  it("asks nothing for members or when the status stays", () => {
    expect(statusChangeConfirmText("ACTIVE", "LEFT", false)).toBeNull();
    expect(statusChangeConfirmText("ACTIVE", "ACTIVE", true)).toBeNull();
  });

  it("warns when an athlete comes back or stops being active", () => {
    expect(statusChangeConfirmText("LEFT", "ACTIVE", true)).toBe(REACTIVATE_CONFIRM_TEXT);
    expect(statusChangeConfirmText("ACTIVE", "LEFT", true)).toMatch(/Deixam de ser criadas mensalidades/);
  });

  it("asks nothing between two inactive states", () => {
    expect(statusChangeConfirmText("LEFT", "PAUSED", true)).toBeNull();
  });
});

describe("emptyForm / todayUtc", () => {
  it("starts with today's entry date and the grid's profile", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T23:30:00Z"));
    expect(todayUtc()).toBe("2026-12-15");
    const athlete = emptyForm("athlete");
    expect(athlete).toMatchObject({ joinedAt: "2026-12-15", status: "ACTIVE", isAthlete: true, isMember: false });
    expect(emptyForm("member")).toMatchObject({ isAthlete: false, isMember: true, showGuardian: false });
  });
});

describe("memberToForm", () => {
  const base = {
    id: "m1",
    fullName: "Ana Silva",
    status: "ACTIVE",
    isAthlete: true,
    isMember: false,
  } as MemberDetail;

  it("fills empty strings for missing fields and takes the modalities' ids", () => {
    const form = memberToForm({ ...base, modalities: [{ id: "k", name: "Kickboxing" }] } as MemberDetail);
    expect(form).toMatchObject({ fullName: "Ana Silva", email: "", phone: "", modalityIds: ["k"], monthlyFeeEuros: "" });
    expect(form.showGuardian).toBe(false);
  });

  it("keeps dates as YYYY-MM-DD, the hand-set fee in euros and opens the guardian block", () => {
    const form = memberToForm({
      ...base,
      birthDate: "2010-05-04T00:00:00.000Z",
      joinedAt: "2024-09-01T10:00:00.000Z",
      monthlyFeeCents: 3500,
      modalityIds: ["a", "b"],
      guardianPhone: "912345678",
    });
    expect(form).toMatchObject({
      birthDate: "2010-05-04",
      joinedAt: "2024-09-01",
      monthlyFeeEuros: "35,00",
      modalityIds: ["a", "b"],
      showGuardian: true,
    });
  });
});

describe("buildMemberBody", () => {
  const form = {
    ...emptyForm("athlete"),
    fullName: "  Ana Silva ",
    email: " Ana@Clube.PT ",
    notes: "  ",
    monthlyFeeEuros: "30",
    trainingPlanId: "tp1",
    memberNumber: " 12 ",
    membershipPlanId: "q1",
    guardianName: "Rui",
  };

  it("trims, nulls empty values and drops the guardian while its block is closed", () => {
    const body = buildMemberBody(form, { paymentsEnabled: false, withPlans: false });
    expect(body).toMatchObject({
      fullName: "Ana Silva",
      email: "ana@clube.pt",
      notes: null,
      guardianName: null,
      membershipPlanId: null,
      memberNumber: null,
    });
    expect(body).not.toHaveProperty("monthlyFeeCents");
    expect(body).not.toHaveProperty("trainingPlanId");
  });

  it("sends the hand-set fee with payments on and the training plan only with the module", () => {
    const body = buildMemberBody({ ...form, showGuardian: true }, { paymentsEnabled: true, withPlans: true });
    expect(body).toMatchObject({ monthlyFeeCents: 3000, trainingPlanId: "tp1", guardianName: "Rui" });
  });

  it("sends the membership number and plan for members", () => {
    const body = buildMemberBody({ ...form, isAthlete: false, isMember: true }, { paymentsEnabled: true, withPlans: true });
    expect(body).toMatchObject({ membershipPlanId: "q1", memberNumber: "12" });
    expect(body).not.toHaveProperty("monthlyFeeCents");
    expect(body).not.toHaveProperty("trainingPlanId");
  });
});
