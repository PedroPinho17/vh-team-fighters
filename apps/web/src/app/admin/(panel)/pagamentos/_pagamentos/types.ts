import { type ChargeRow, type PaymentMethod, type PlanKind, PAYMENT_METHOD_LABEL } from "@/lib/billing";

export type ChargesList = { items: ChargeRow[]; total: number; page: number; limit: number };
export type Summary = {
  period: string | null;
  kind: string | null;
  totals: {
    count: number;
    amountCents: number;
    paidCents: number;
    outstandingCents: number;
    overdueCount: number;
    overdueCents: number;
  };
};
export type GenerateResult = { period: string; kind: PlanKind; created: number; skipped: number };
export type ReminderResult = {
  dryRun: boolean;
  daysBeforeDue: number;
  beforeDue: number;
  overdue: number;
  enqueued: number;
  skippedAlreadySent: number;
  skippedNoEmail: number;
};
export type PaymentRow = {
  id: string;
  amountCents: number;
  method: PaymentMethod;
  paidAt: string;
  reference?: string | null;
  notes?: string | null;
};

export const METHODS = Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[];
export const PAGE_SIZE = 50;
