import {
  formatCentsAsEuros,
  INVALID_NIF_MESSAGE,
  INVALID_PHONE_MESSAGE,
  isValidPhone,
  isValidPtNif,
  normalizePhone,
  normalizePtNif,
} from "@vh/shared";
import { isPlausibleEmail, normalizeTextInput } from "@/lib/form-ux";
import type { ApiFieldRule } from "@/hooks/use-field-errors";
import type { MemberStatus } from "@/lib/billing";
import { REACTIVATE_CONFIRM_TEXT, monthlyOverrideCents } from "@/lib/new-athlete";
import type { MembersGridMode } from "@/lib/members-list";
import type { MemberDetail, MemberForm } from "./types";

/** Leaving / pausing stops future fees; coming back charges only this month. */
export function statusChangeConfirmText(
  from: MemberStatus,
  to: MemberStatus,
  isAthlete: boolean,
): string | null {
  if (!isAthlete || from === to) return null;
  if (to === "ACTIVE") return REACTIVATE_CONFIRM_TEXT;
  if (from === "ACTIVE") {
    return "Deixam de ser criadas mensalidades a partir do próximo mês. As cobranças em dívida mantêm-se.";
  }
  return null;
}

export const MEMBER_EMAIL_MESSAGE = "Email inválido. Exemplo: nome@clube.pt.";

/** API messages shown under a field of the athlete / member form. */
export const MEMBER_API_FIELDS: readonly ApiFieldRule[] = [
  ["nif", /NIF/],
  ["memberNumber", /número de sócio/i],
  ["modalityIds", /modalidade/i],
];

/**
 * Athlete / member form: checks before sending, one pt-PT message per field
 * (docs/ux-checklist.md §2). The API validates again.
 */
export function validateMemberForm(
  form: Pick<
    MemberForm,
    | "fullName" | "email" | "phone" | "nif" | "isAthlete" | "isMember" | "modalityIds"
    | "monthlyFeeEuros" | "memberNumber" | "membershipPlanId" | "showGuardian"
    | "guardianPhone" | "guardianEmail"
  >,
  opts: { mode: MembersGridMode; membershipEnabled: boolean },
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.fullName.trim()) errors.fullName = "Indica o nome completo.";
  if (form.email.trim() && !isPlausibleEmail(form.email)) errors.email = MEMBER_EMAIL_MESSAGE;
  if (form.phone.trim() && !isValidPhone(form.phone)) errors.phone = INVALID_PHONE_MESSAGE;
  if (form.nif.trim() && !isValidPtNif(form.nif)) errors.nif = INVALID_NIF_MESSAGE;
  if (form.isAthlete && !form.modalityIds.length) errors.modalityIds = "Escolhe pelo menos uma modalidade.";
  if (form.isAthlete && form.monthlyFeeEuros.trim()) {
    const cents = monthlyOverrideCents(form.monthlyFeeEuros);
    if (cents == null || cents < 1) errors.monthlyFee = "Indica uma mensalidade válida ou deixa o campo vazio.";
  }
  // Only required where the field is shown (the API itself accepts no number).
  const memberNumberShown = opts.mode === "member" || opts.membershipEnabled;
  if (form.isMember && memberNumberShown && !form.memberNumber.trim()) {
    errors.memberNumber = "Indica o número de sócio.";
  }
  if (opts.mode === "member" && form.isMember && !form.membershipPlanId) {
    errors.membershipPlanId = "Seleciona um plano de quota.";
  }
  if (form.showGuardian && form.guardianPhone.trim() && !isValidPhone(form.guardianPhone)) {
    errors.guardianPhone = INVALID_PHONE_MESSAGE;
  }
  if (form.showGuardian && form.guardianEmail.trim() && !isPlausibleEmail(form.guardianEmail)) {
    errors.guardianEmail = MEMBER_EMAIL_MESSAGE;
  }
  return errors;
}

export function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export function emptyForm(mode: MembersGridMode): MemberForm {
  const today = todayUtc();
  return {
    fullName: "",
    email: "",
    phone: "",
    nif: "",
    birthDate: "",
    status: "ACTIVE",
    joinedAt: today,
    notes: "",
    photoKey: "",
    address: "",
    citizenCardNumber: "",
    modalityIds: [],
    monthlyFeeEuros: "",
    trainingPlanId: "",
    membershipPlanId: "",
    memberNumber: "",
    isAthlete: mode === "athlete",
    isMember: mode === "member",
    guardianName: "",
    guardianPhone: "",
    guardianEmail: "",
    showGuardian: false,
  };
}

export function memberToForm(m: MemberDetail): MemberForm {
  return {
    fullName: m.fullName,
    email: m.email ?? "",
    phone: m.phone ?? "",
    nif: m.nif ?? "",
    birthDate: m.birthDate?.slice(0, 10) ?? "",
    status: m.status,
    joinedAt: m.joinedAt?.slice(0, 10) ?? todayUtc(),
    notes: m.notes ?? "",
    photoKey: m.photoKey ?? "",
    address: m.address ?? "",
    citizenCardNumber: m.citizenCardNumber ?? "",
    modalityIds: m.modalityIds ?? m.modalities?.map((mod) => mod.id) ?? [],
    monthlyFeeEuros: m.monthlyFeeCents != null ? formatCentsAsEuros(m.monthlyFeeCents) : "",
    trainingPlanId: m.trainingPlanId ?? "",
    membershipPlanId: m.membershipPlanId ?? "",
    memberNumber: m.memberNumber ?? "",
    isAthlete: m.isAthlete,
    isMember: m.isMember,
    guardianName: m.guardianName ?? "",
    guardianPhone: m.guardianPhone ?? "",
    guardianEmail: m.guardianEmail ?? "",
    showGuardian: Boolean(m.guardianName || m.guardianPhone || m.guardianEmail),
  };
}

/** Request body of the athlete / member form (POST and PATCH /api/admin/members). */
export function buildMemberBody(
  form: MemberForm,
  { paymentsEnabled, withPlans }: { paymentsEnabled: boolean; withPlans: boolean },
) {
  const body: Record<string, unknown> = {
    fullName: form.fullName.trim(),
    email: normalizeTextInput(form.email, "email") || null,
    phone: normalizePhone(form.phone) ?? (form.phone.trim() || null),
    nif: normalizePtNif(form.nif),
    birthDate: form.birthDate || null,
    status: form.status,
    joinedAt: form.joinedAt || null,
    notes: form.notes.trim() || null,
    photoKey: form.photoKey || null,
    address: form.address.trim() || null,
    citizenCardNumber: form.citizenCardNumber.trim() || null,
    modalityIds: form.modalityIds,
    isAthlete: form.isAthlete,
    isMember: form.isMember,
    guardianName: form.showGuardian ? form.guardianName.trim() || null : null,
    guardianPhone: form.showGuardian
      ? normalizePhone(form.guardianPhone) ?? (form.guardianPhone.trim() || null)
      : null,
    guardianEmail: form.showGuardian
      ? normalizeTextInput(form.guardianEmail, "email") || null
      : null,
  };
  if (form.isAthlete && paymentsEnabled) {
    body.monthlyFeeCents = monthlyOverrideCents(form.monthlyFeeEuros);
  }
  // Plan fields only with the module on: the API refuses them otherwise (stored plans stay).
  if (form.isAthlete && withPlans) body.trainingPlanId = form.trainingPlanId || null;
  if (form.isMember) {
    body.membershipPlanId = form.membershipPlanId || null;
    body.memberNumber = form.memberNumber.trim() || null;
  } else {
    body.membershipPlanId = null;
    body.memberNumber = null;
  }
  return body;
}
