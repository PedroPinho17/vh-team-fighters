import {
  apiErrorMessage,
  formatCentsAsEuros,
  parseEurosToCents,
  type ChargeKind,
} from "@vh/shared";

export type { ChargeKind };
import { getApiBase } from "@/lib/api";
import { ApiError } from "@/lib/admin-api";

export type PlanKind = "TRAINING" | "MEMBERSHIP";
export type BillingCycle = "MONTHLY" | "ANNUAL";
export type MemberStatus = "ACTIVE" | "PAUSED" | "LEFT";
export type ChargeStatus = "PENDING" | "PAID" | "PARTIAL" | "WAIVED";
export type PaymentMethod = "CASH" | "MBWAY" | "TRANSFER" | "CARD" | "OTHER";

export type PublicPlan = {
  id: string;
  name: string;
  description?: string | null;
  billingCycle: BillingCycle;
  amountCents: number;
  dueDay: number;
  sortOrder: number;
};

export type AdminPlan = PublicPlan & {
  kind: PlanKind;
  isPublic: boolean;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type MemberListItem = {
  id: string;
  fullName: string;
  email?: string | null;
  phone?: string | null;
  memberNumber?: string | null;
  status: MemberStatus;
  isAthlete: boolean;
  isMember: boolean;
  membershipPlanId?: string | null;
  enrollmentId?: string | null;
  membershipPlan?: { id: string; name: string } | null;
  overdueCount: number;
  period?: string;
  periodPaymentStatus?: "PAID" | "UNPAID" | "PARTIAL" | "WAIVED" | "NONE";
  periodAmountCents?: number;
  periodPaidAt?: string | null;
  registrationDebt?: boolean;
  /** Remaining cents on open REGISTRATION charge(s), when known. */
  registrationDebtCents?: number;
  modalityIds?: string[];
  modalities?: Array<{ id: string; name: string; slug?: string }>;
  photoKey?: string | null;
  address?: string | null;
  citizenCardNumber?: string | null;
};

export type ChargeRow = {
  id: string;
  memberId: string;
  planId: string | null;
  kind: ChargeKind;
  period: string;
  suggestedAmountCents: number;
  amountCents: number;
  amountOverridden: boolean;
  overrideReason?: string | null;
  dueDate: string;
  status: ChargeStatus;
  waivedReason?: string | null;
  paidCents: number;
  remainingCents: number;
  isOverdue: boolean;
  amountPendingConfirmation?: boolean;
  whatsappUrl?: string | null;
  member?: {
    id: string;
    fullName: string;
    email?: string | null;
    phone?: string | null;
    memberNumber?: string | null;
    /** Active modality names, shown under the name. */
    modalities?: string[];
    /** Own or guardian email / valid phone (what «Enviar notificação» can use). */
    hasEmail?: boolean;
    hasPhone?: boolean;
  } | null;
  plan?: { id: string; name: string; kind: PlanKind } | null;
  /** Last «Enviar notificação» that reached this athlete, ISO; null if none. */
  lastNotifiedAt?: string | null;
};

export const MEMBER_STATUS_LABEL: Record<MemberStatus, string> = {
  ACTIVE: "Ativo",
  PAUSED: "Em pausa",
  LEFT: "Saiu",
};

export const CHARGE_STATUS_LABEL: Record<ChargeStatus, string> = {
  PENDING: "Pendente",
  PAID: "Pago",
  PARTIAL: "Parcial",
  WAIVED: "Isento",
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: "Dinheiro",
  MBWAY: "MB Way",
  TRANSFER: "Transferência",
  CARD: "Cartão",
  OTHER: "Outro",
};

export const PLAN_KIND_LABEL: Record<PlanKind, string> = {
  TRAINING: "Mensalidade",
  MEMBERSHIP: "Quota",
};

export const CHARGE_KIND_LABEL: Record<ChargeKind, string> = {
  REGISTRATION: "Inscrição",
  MONTHLY: "Mensalidade",
  MEMBERSHIP: "Quota",
};

/** Filter value for charge lists (API accepts legacy TRAINING as MONTHLY). */
export type ChargeKindFilter = ChargeKind | "TRAINING";

/** Human label for a charge row (includes period when relevant). */
export function chargeRowLabel(kind: ChargeKind, period: string): string {
  if (kind === "REGISTRATION" || period === "INSCRICAO") {
    return CHARGE_KIND_LABEL.REGISTRATION;
  }
  if (kind === "MONTHLY") {
    return period.match(/^\d{4}-\d{2}$/) ? `Mensalidade ${period}` : CHARGE_KIND_LABEL.MONTHLY;
  }
  return period.match(/^\d{4}$/) ? `Quota ${period}` : CHARGE_KIND_LABEL.MEMBERSHIP;
}

export function formatPlanPrice(amountCents: number, cycle: BillingCycle): string {
  const euros = formatCentsAsEuros(amountCents).replace(/,00$/, "");
  return cycle === "ANNUAL" ? `${euros} €/ano` : `${euros} €/mês`;
}

export function billingCycleLabel(cycle: BillingCycle): string {
  return cycle === "ANNUAL" ? "anual" : "mensal";
}

export function eurosInputToCents(input: string): number | null {
  const parsed = parseEurosToCents(input);
  return parsed.ok ? parsed.value : null;
}

export function currentPeriodMonth(now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

/** Calendar month in Europe/Lisbon (`YYYY-MM`), matching the members API default. */
export function currentLisbonMonth(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Lisbon",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

export function currentPeriodYear(now = new Date()): string {
  return String(now.getUTCFullYear());
}

export function formatDatePt(iso: string | null | undefined): string {
  if (!iso) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** Download a binary admin export (CSV/PDF). Returns whether the file was truncated. */
export async function adminDownload(
  path: string,
  fallbackFilename: string,
): Promise<{ truncated: boolean; filename: string }> {
  const res = await fetch(`${getApiBase()}${path}`, { credentials: "include" });
  if (!res.ok) {
    throw new ApiError(res.status, apiErrorMessage(res.status, await res.text().catch(() => "")));
  }
  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const match = /filename="([^"]+)"/i.exec(disposition);
  const filename = match?.[1] ?? fallbackFilename;
  const truncated = res.headers.get("X-Export-Truncated") === "true";
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  a.style.display = "none";
  // Firefox only follows clicks on anchors that are in the document; revoke after the
  // click has been dispatched so the download is not cancelled.
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return { truncated, filename };
}
