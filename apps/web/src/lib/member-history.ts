import { formatCentsAsEuros } from "@vh/shared";

/** Mirrors `GET /api/admin/members/:id/history` (apps/api/src/members/member-history.ts). */
export type MemberHistoryType =
  | "REGISTERED"
  | "CONVERTED"
  | "CHARGE"
  | "PAYMENT"
  | "PAYMENT_VOIDED"
  | "WAIVED"
  | "REMINDER"
  | "STATUS_CHANGE"
  | "UPDATED";

export type MemberHistoryEntry = {
  id: string;
  timestamp: string;
  type: MemberHistoryType;
  title: string;
  detail?: string;
  amountCents?: number;
  meta?: Record<string, string | number | boolean | null>;
};

export type MemberHistoryResponse = {
  memberId: string;
  limit: number;
  items: MemberHistoryEntry[];
};

/** The drawer asks for the API's maximum, so the timeline goes back to registration. */
export const MEMBER_HISTORY_LIMIT = 200;

export const HISTORY_TYPE_LABEL: Record<MemberHistoryType, string> = {
  REGISTERED: "Registo",
  CONVERTED: "Inscrição",
  CHARGE: "Cobrança",
  PAYMENT: "Pagamento",
  PAYMENT_VOIDED: "Anulação",
  WAIVED: "Isenção",
  REMINDER: "Email",
  STATUS_CHANGE: "Estado",
  UPDATED: "Alteração",
};

const TONE: Record<MemberHistoryType, string> = {
  REGISTERED: "border-sky-400/40 bg-sky-500/10 text-sky-200",
  CONVERTED: "border-sky-400/40 bg-sky-500/10 text-sky-200",
  CHARGE: "border-white/20 bg-white/5 text-cream/80",
  PAYMENT: "border-emerald-400/40 bg-emerald-500/10 text-emerald-200",
  PAYMENT_VOIDED: "border-red-400/40 bg-red-500/10 text-red-200",
  WAIVED: "border-amber-400/40 bg-amber-500/10 text-amber-200",
  REMINDER: "border-violet-400/40 bg-violet-500/10 text-violet-200",
  STATUS_CHANGE: "border-orange-400/40 bg-orange-500/10 text-orange-200",
  UPDATED: "border-white/20 bg-white/5 text-cream/70",
};

/** Tailwind classes for an entry's type badge (unknown types fall back to neutral). */
export function historyBadgeClass(type: string): string {
  return TONE[type as MemberHistoryType] ?? TONE.UPDATED;
}

export function historyTypeLabel(type: string): string {
  return HISTORY_TYPE_LABEL[type as MemberHistoryType] ?? "Evento";
}

const DATE_TIME = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** "2026-02-05T10:00:00.000Z" → "05/02/2026, 10:00" (Lisbon time). */
export function formatHistoryDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return DATE_TIME.format(date);
}

/** Euro amount for the entry, negative for a voided payment; null when it has none. */
export function historyAmountLabel(entry: Pick<MemberHistoryEntry, "type" | "amountCents">): string | null {
  if (typeof entry.amountCents !== "number") return null;
  const euros = `${formatCentsAsEuros(entry.amountCents)} €`;
  return entry.type === "PAYMENT_VOIDED" ? `−${euros}` : euros;
}
