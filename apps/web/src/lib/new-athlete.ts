import {
  INVALID_PHONE_MESSAGE,
  isValidPhone,
  normalizePhone,
  parseEurosToCents,
} from "@vh/shared";
import { ApiError } from "@/lib/admin-api";
import type { MemberStatus } from "@/lib/billing";
import { formatEuroDisplay } from "@/lib/billing-ui";
import { isPlausibleEmail, normalizeTextInput } from "@/lib/form-ux";

/** «Taxa de inscrição» options of the «Novo atleta» form (same values as the API). */
export type RegistrationMode = "CHARGE" | "LEGACY" | "EXEMPT";

export const REGISTRATION_MODE_OPTIONS: ReadonlyArray<{
  value: RegistrationMode;
  label: string;
  hint: string;
}> = [
  {
    value: "CHARGE",
    label: "Cobrar taxa de inscrição",
    hint: "Fica por pagar até ser registado o pagamento.",
  },
  {
    value: "LEGACY",
    label: "Anterior à app (não cobrar)",
    hint: "O atleta já pagou a inscrição antes de o clube usar esta aplicação. Não é registado nenhum pagamento.",
  },
  {
    value: "EXEMPT",
    label: "Isenta",
    hint: "Não é cobrada. Indica o motivo.",
  },
];

/** Shown under the modalities: billing follows the modalities from the next month on. */
export const MODALITY_CHANGE_HINT =
  "A mensalidade é calculada pelas modalidades. Alterações às modalidades aplicam-se a partir do próximo mês.";

export const REACTIVATE_CONFIRM_TEXT = "Ao reativar, é cobrada apenas a mensalidade deste mês.";

export const PAYMENTS_OFF_MESSAGE =
  "O módulo de pagamentos está desativado: não é possível criar atletas nem cobranças. Ativa-o em Sistema → Módulos.";

export const WAIVER_REASON_MAX = 200;

export type NewAthleteForm = {
  fullName: string;
  email: string;
  phone: string;
  birthDate: string;
  guardianName: string;
  guardianPhone: string;
  guardianEmail: string;
  modalityIds: string[];
  joinedAt: string;
  notes: string;
  registrationMode: RegistrationMode;
  /** «Cobrar»: euros typed by the admin, prefilled from the settings fee. */
  registrationEuros: string;
  /** «Isenta»: required short reason. */
  exemptReason: string;
  /** Only when the modalities have no price: euros typed by the admin. */
  monthlyEuros: string;
  /** Module «plans» only: optional training plan id ("" = none). */
  trainingPlanId: string;
  /** Send «Boas-vindas ao clube» after create when the athlete has email. */
  sendWelcomeEmail: boolean;
};

export type NewAthletePrefill = {
  fullName?: string;
  email?: string;
  phone?: string;
  notes?: string;
  enrollmentId?: string;
};

/** GET /api/admin/members/pricing */
export type AthletePricing = {
  period: string;
  monthlyCents: number;
  firstMonthCents: number;
  prorationRatio: string | null;
  priced: boolean;
  missingPriceGroup: boolean;
  /** Where the monthly price came from (same precedence as billing). */
  feeSource?: "override" | "plan" | "modalities";
  registrationFeeCents: number;
};

/** GET /api/admin/members/pricing for the chosen modalities (and plan, module «plans»). */
export function pricingPath(modalityIds: string[], trainingPlanId = ""): string {
  const qs = new URLSearchParams({ modalityIds: modalityIds.join(",") });
  if (trainingPlanId) qs.set("planId", trainingPlanId);
  return `/api/admin/members/pricing?${qs}`;
}

export type DuplicateMatch = {
  id: string;
  fullName: string;
  status: MemberStatus;
  isAthlete: boolean;
  isMember: boolean;
  matchedBy: Array<"email" | "phone">;
};

export type DuplicateConflict = { message: string; matches: DuplicateMatch[] };

export function emptyNewAthleteForm(today: string, prefill: NewAthletePrefill = {}): NewAthleteForm {
  return {
    fullName: prefill.fullName ?? "",
    email: prefill.email ?? "",
    phone: prefill.phone ?? "",
    birthDate: "",
    guardianName: "",
    guardianPhone: "",
    guardianEmail: "",
    modalityIds: [],
    joinedAt: today,
    notes: prefill.notes ?? "",
    registrationMode: "CHARGE",
    registrationEuros: "",
    exemptReason: "",
    monthlyEuros: "",
    trainingPlanId: "",
    sendWelcomeEmail: true,
  };
}

const MONTHS_PT = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/** "2026-12" → "dezembro". */
export function monthNamePt(period: string): string {
  const month = Number(period.slice(5, 7));
  return MONTHS_PT[month - 1] ?? period;
}

function centsOf(euros: string): number | null {
  const parsed = parseEurosToCents(euros.trim());
  return parsed.ok && parsed.value != null ? parsed.value : null;
}

/** Registration amount the summary and the body use (null = invalid / not typed yet). */
export function registrationCents(form: NewAthleteForm, pricing: AthletePricing | null): number | null {
  if (form.registrationMode !== "CHARGE") return 0;
  if (!form.registrationEuros.trim()) return pricing?.registrationFeeCents ?? null;
  return centsOf(form.registrationEuros);
}

/** Same rule as the API: "12/31" of the full fee, rounded to the cent. */
export function applyProrationRatio(fullCents: number, ratio: string | null): number {
  const match = ratio ? /^(\d+)\/(\d+)$/.exec(ratio) : null;
  if (!match) return fullCents;
  const numerator = Number(match[1]);
  const denominator = Number(match[2]);
  if (!denominator || numerator > denominator) return fullCents;
  return Math.round((fullCents * numerator) / denominator);
}

/** This month's fee: the modality price or the typed one, prorated if the club does so. */
export function firstMonthCents(form: NewAthleteForm, pricing: AthletePricing | null): number | null {
  if (!pricing) return null;
  if (pricing.priced) return pricing.firstMonthCents;
  const typed = form.monthlyEuros.trim() ? centsOf(form.monthlyEuros) : null;
  return typed == null ? null : applyProrationRatio(typed, pricing.prorationRatio);
}

/**
 * «Primeiro pagamento: 25,00 € (inscrição) + 30,00 € (mensalidade de dezembro) = 55,00 €».
 * Null while there is nothing to add up yet (no modality chosen, no price).
 */
export function firstPaymentSummary(
  form: NewAthleteForm,
  pricing: AthletePricing | null,
  planName?: string | null,
): string | null {
  const month = firstMonthCents(form, pricing);
  const registration = registrationCents(form, pricing);
  if (!pricing || month == null || registration == null || !form.modalityIds.length) return null;
  const plan = pricing.feeSource === "plan" && planName ? `, plano «${planName}»` : "";
  const monthLabel = `mensalidade de ${monthNamePt(pricing.period)}${plan}${pricing.prorationRatio ? ", proporcional" : ""}`;
  const parts: string[] = [];
  if (form.registrationMode === "CHARGE") parts.push(`${formatEuroDisplay(registration)} (inscrição)`);
  parts.push(`${formatEuroDisplay(month)} (${monthLabel})`);
  const total = registration + month;
  const sum = parts.length > 1 ? `${parts.join(" + ")} = ${formatEuroDisplay(total)}` : parts[0];
  const note =
    form.registrationMode === "LEGACY"
      ? " Inscrição anterior à app: não é cobrada."
      : form.registrationMode === "EXEMPT"
        ? " Inscrição isenta: não é cobrada."
        : "";
  return `Primeiro pagamento: ${sum}.${note}`;
}

/** First problem of the form in pt-PT, or null (native validation covers the name). */
/**
 * «Novo atleta»: one pt-PT message per invalid field, keyed by the form field
 * (docs/ux-checklist.md §2). The API validates again.
 */
export function newAthleteFieldErrors(
  form: NewAthleteForm,
  pricing: AthletePricing | null,
): Partial<Record<keyof NewAthleteForm, string>> {
  const errors: Partial<Record<keyof NewAthleteForm, string>> = {};
  if (form.fullName.trim().length < 2) errors.fullName = "Indica o nome completo.";
  if (form.email.trim() && !isPlausibleEmail(form.email)) errors.email = "Email inválido. Exemplo: nome@clube.pt.";
  if (!form.joinedAt) errors.joinedAt = "Indica a data de entrada.";
  const legacy = newAthleteFormErrorByField(form, pricing);
  return { ...errors, ...legacy };
}

/** The checks of newAthleteFormError, each under its field. */
function newAthleteFormErrorByField(
  form: NewAthleteForm,
  pricing: AthletePricing | null,
): Partial<Record<keyof NewAthleteForm, string>> {
  const errors: Partial<Record<keyof NewAthleteForm, string>> = {};
  if (!form.modalityIds.length) errors.modalityIds = "Escolhe pelo menos uma modalidade.";
  if (form.phone.trim() && !isValidPhone(form.phone)) errors.phone = INVALID_PHONE_MESSAGE;
  if (form.guardianPhone.trim() && !isValidPhone(form.guardianPhone)) errors.guardianPhone = INVALID_PHONE_MESSAGE;
  if (form.guardianEmail.trim() && !isPlausibleEmail(form.guardianEmail)) {
    errors.guardianEmail = "Email inválido. Exemplo: nome@clube.pt.";
  }
  if (form.registrationMode === "CHARGE") {
    const cents = registrationCents(form, pricing);
    if (cents == null || cents < 1) errors.registrationEuros = "Indica um valor de inscrição válido.";
  }
  if (form.registrationMode === "EXEMPT" && !form.exemptReason.trim()) {
    errors.exemptReason = "Indica o motivo da isenção.";
  }
  if (pricing && !pricing.priced) {
    const cents = monthlyOverrideCents(form.monthlyEuros);
    if (cents == null || cents < 1) {
      errors.monthlyEuros = "As modalidades escolhidas não têm preço. Indica o valor da mensalidade.";
    }
  }
  return errors;
}

export function newAthleteFormError(form: NewAthleteForm, pricing: AthletePricing | null): string | null {
  if (!form.modalityIds.length) return "Escolhe pelo menos uma modalidade.";
  if (form.phone.trim() && !isValidPhone(form.phone)) return INVALID_PHONE_MESSAGE;
  if (form.guardianPhone.trim() && !isValidPhone(form.guardianPhone)) {
    return INVALID_PHONE_MESSAGE;
  }
  if (form.registrationMode === "CHARGE") {
    const cents = registrationCents(form, pricing);
    if (cents == null || cents < 1) return "Indica um valor de inscrição válido.";
  }
  if (form.registrationMode === "EXEMPT" && !form.exemptReason.trim()) {
    return "Indica o motivo da isenção.";
  }
  if (pricing && !pricing.priced) {
    const cents = monthlyOverrideCents(form.monthlyEuros);
    if (cents == null || cents < 1) {
      return "As modalidades escolhidas não têm preço. Indica o valor da mensalidade.";
    }
  }
  return null;
}

/** POST /api/admin/members body for a new athlete (`force` after «Criar mesmo assim»). */
export function buildNewAthleteBody(
  form: NewAthleteForm,
  pricing: AthletePricing | null,
  opts: { enrollmentId?: string; force?: boolean; plansEnabled?: boolean } = {},
): Record<string, unknown> {
  const guardian = {
    guardianName: form.guardianName.trim() || null,
    guardianPhone: normalizePhone(form.guardianPhone) ?? (form.guardianPhone.trim() || null),
    guardianEmail: normalizeTextInput(form.guardianEmail, "email") || null,
  };
  const registration: Record<string, unknown> = { mode: form.registrationMode };
  if (form.registrationMode === "CHARGE") {
    const cents = registrationCents(form, pricing);
    if (cents != null) registration.amountCents = cents;
  }
  if (form.registrationMode === "EXEMPT") registration.reason = form.exemptReason.trim();
  const body: Record<string, unknown> = {
    fullName: form.fullName.trim(),
    email: normalizeTextInput(form.email, "email") || null,
    phone: normalizePhone(form.phone) ?? (form.phone.trim() || null),
    birthDate: form.birthDate || null,
    joinedAt: form.joinedAt || null,
    notes: form.notes.trim() || null,
    modalityIds: form.modalityIds,
    isAthlete: true,
    isMember: false,
    status: "ACTIVE",
    ...guardian,
    registration,
  };
  if (pricing && !pricing.priced) body.monthlyFeeCents = monthlyOverrideCents(form.monthlyEuros);
  // Plan fields only exist with the «plans» module on (the API refuses them otherwise).
  if (opts.plansEnabled) body.trainingPlanId = form.trainingPlanId || null;
  if (opts.enrollmentId) body.enrollmentId = opts.enrollmentId;
  if (opts.force) body.force = true;
  if (form.sendWelcomeEmail && body.email) body.sendWelcomeEmail = true;
  return body;
}

/** Full monthly fee typed by hand (stored on the athlete as `monthlyFeeCents`). */
export function monthlyOverrideCents(euros: string): number | null {
  return euros.trim() ? centsOf(euros) : null;
}

/** The 409 «Já existe um atleta com este email/telefone» with its matches, or null. */
export function duplicateConflict(err: unknown): DuplicateConflict | null {
  if (!(err instanceof ApiError) || err.status !== 409) return null;
  const body = err.body as { code?: unknown; matches?: unknown } | null;
  if (!body || body.code !== "DUPLICATE_MEMBER" || !Array.isArray(body.matches)) return null;
  const matches = body.matches.filter(
    (m): m is DuplicateMatch =>
      !!m && typeof m === "object" && typeof (m as DuplicateMatch).id === "string",
  );
  return matches.length ? { message: err.message, matches } : null;
}

/** «email e telefone» / «email» / «telefone». */
export function matchedByLabel(match: Pick<DuplicateMatch, "matchedBy">): string {
  const parts = match.matchedBy.map((m) => (m === "email" ? "email" : "telefone"));
  return parts.join(" e ");
}

/** A returning athlete (Em pausa / Saiu) can be reopened; an active one only opened. */
export function canReactivate(match: DuplicateMatch): boolean {
  return match.isAthlete && match.status !== "ACTIVE";
}

/** Title for the duplicate-athlete confirmation dialog. */
export function duplicateModalTitle(matches: DuplicateMatch[]): string {
  const first = matches[0];
  if (!first) return "Já existe um atleta duplicado";
  if (first.matchedBy.includes("email")) return "Já existe um atleta com este email";
  return "Já existe um atleta com este telefone";
}

/** PATCH body that reopens a matched athlete with the modalities chosen in the form. */
export function buildReactivateBody(form: NewAthleteForm, enrollmentId?: string): Record<string, unknown> {
  const body: Record<string, unknown> = { status: "ACTIVE", modalityIds: form.modalityIds };
  if (enrollmentId) body.enrollmentId = enrollmentId;
  return body;
}
