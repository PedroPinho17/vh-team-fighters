import type { Modality } from "@/lib/site-content";
import type { ChargeRow, MemberListItem, MemberStatus, PaymentMethod, PlanKind } from "@/lib/billing";
import type { MemberRegistration } from "@/lib/registrations";
import type { MembersGridMode } from "@/lib/members-list";

/** Types shared by the athletes / members grid (training plan fields are sent only when withPlans). */

export const PAGE_SIZE = 50;
/** Charges loaded for the detail drawer (API returns newest due date first). */
export const DRAWER_CHARGES_LIMIT = 50;

export type AdminModality = Modality & { priceGroupId?: string | null };

export type DrawerTab = "summary" | "history" | "privacy";

export type MembersListResponse = {
  items: MemberListItem[];
  total: number;
  page: number;
  limit: number;
};

export type ChargesListResponse = { items: ChargeRow[]; total: number };

export type RawPayment = {
  id: string;
  amountCents: number;
  method: PaymentMethod;
  paidAt: string;
  reference?: string | null;
};

export type MemberDetail = MemberListItem & {
  /** Sum of every open charge, computed on the server (not the first page of rows). */
  openDebtCents?: number;
  nif?: string | null;
  birthDate?: string | null;
  guardianName?: string | null;
  guardianPhone?: string | null;
  guardianEmail?: string | null;
  notes?: string | null;
  photoKey?: string | null;
  address?: string | null;
  citizenCardNumber?: string | null;
  joinedAt?: string | null;
  /** Publication consent (RGPD): date, who gave it and as what. */
  publicationConsentAt?: string | null;
  publicationConsentBy?: string | null;
  publicationConsentRole?: "SELF" | "GUARDIAN" | null;
  /** Set once the athlete was anonymised (no personal data left). */
  anonymisedAt?: string | null;
  /** Monthly fee typed by hand; null = from the modalities. */
  monthlyFeeCents?: number | null;
  /** Module «plans» only (absent while the module is off). */
  trainingPlanId?: string | null;
  /** Registration (inscrição) status, for athletes while payments is on. */
  registration?: MemberRegistration | null;
  recentCharges?: unknown;
  recentPayments?: unknown;
};

export type GenerateResult = {
  period: string;
  kind: PlanKind;
  created: number;
  skipped: number;
};

export type MemberForm = {
  fullName: string;
  email: string;
  phone: string;
  nif: string;
  birthDate: string;
  status: MemberStatus;
  joinedAt: string;
  notes: string;
  photoKey: string;
  address: string;
  citizenCardNumber: string;
  modalityIds: string[];
  /** Athletes: monthly fee typed by hand (empty = from the modalities). */
  monthlyFeeEuros: string;
  /** Athletes, module «plans» only: optional training plan ("" = none). */
  trainingPlanId: string;
  membershipPlanId: string;
  memberNumber: string;
  isAthlete: boolean;
  isMember: boolean;
  guardianName: string;
  guardianPhone: string;
  guardianEmail: string;
  showGuardian: boolean;
};

export type MembersGridProps = {
  mode: MembersGridMode;
  title: string;
  subtitle: string;
  paymentsEnabled: boolean;
  membershipEnabled: boolean;
  /** Module «Lembretes por email»: the email channel of «Enviar notificação» needs it. */
  emailRemindersEnabled?: boolean;
  /** Module «plans»: athletes get an optional training plan. */
  plansEnabled?: boolean;
};
