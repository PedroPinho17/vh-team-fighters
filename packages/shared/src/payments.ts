import { getBrandConfig } from "./brand";
import { formatCurrency, formatDate } from "./format";
import { periodLabelPt } from "./notifications";

export type PlanKind = "TRAINING" | "MEMBERSHIP";
export type ChargeKind = "REGISTRATION" | "MONTHLY" | "MEMBERSHIP";
export type BillingCycle = "MONTHLY" | "ANNUAL";
export type MemberStatus = "ACTIVE" | "PAUSED" | "LEFT";
export type ChargeStatus = "PENDING" | "PAID" | "PARTIAL" | "WAIVED";
export type PaymentMethod = "CASH" | "MBWAY" | "TRANSFER" | "CARD" | "OTHER";
export type ReminderType = "RECEIPT" | "BEFORE_DUE" | "OVERDUE";

/**
 * Ceiling of a single charge amount (1 000,00 EUR): one-off charges, amount overrides,
 * a new athlete's registration fee and imported amounts. Payments are not capped by it
 * (a lump sum may settle several charges); they are bounded by the debt itself.
 */
export const MAX_CHARGE_AMOUNT_CENTS = 100_000;

/**
 * Normalize a Portuguese phone number for WhatsApp (`wa.me`).
 * Returns digits only with country code `351`, or `null` if invalid.
 *
 * - "912 345 678" (PT mobile) → "351912345678"
 * - "+351 …" / "00351 …" / "351…" → country code kept
 * - "0…" without "+" / "00" is a national trunk prefix, not a country code → null
 *   (wa.me needs the country code; guessing would message the wrong person)
 */
export function normalizeWhatsAppDigits(
  phone: string | null | undefined,
): string | null {
  if (!phone) return null;
  let digits = phone.trim().replace(/[^\d+]/g, "");
  let international = false;
  if (digits.startsWith("+")) {
    digits = digits.slice(1);
    international = true;
  } else if (digits.startsWith("00")) {
    digits = digits.slice(2);
    international = true;
  }
  if (!/^\d+$/.test(digits)) return null; // a "+" left in the middle
  if (!international && digits.startsWith("0")) return null;

  if (/^9\d{8}$/.test(digits)) {
    digits = `351${digits}`;
  }

  if (!/^3519\d{8}$/.test(digits) && !/^\d{10,15}$/.test(digits)) {
    return null;
  }
  if (digits.length < 10 || digits.length > 15) return null;
  return digits;
}

/**
 * Build a WhatsApp click-to-chat URL. Returns `null` when the phone is invalid.
 */
export function buildWhatsAppReminderUrl(
  phone: string | null | undefined,
  message: string,
): string | null {
  const digits = normalizeWhatsAppDigits(phone);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export type ReminderMessageInput = {
  kind: PlanKind | ChargeKind;
  memberName: string;
  planName: string;
  period: string;
  amountCents: number;
  dueDate: string;
  overdue: boolean;
  clubName?: string;
  paymentInstructions?: string | null;
};

/**
 * Clean pt-PT WhatsApp / SMS reminder copy (no emojis).
 */
export type PaymentReminderLine = Omit<ReminderMessageInput, "memberName" | "clubName">;

function kindLabelPt(kind: PlanKind | ChargeKind): string {
  if (kind === "MEMBERSHIP") return "quota de sócio";
  if (kind === "REGISTRATION") return "inscrição";
  return "mensalidade";
}

/**
 * One WhatsApp message when the athlete has several open charges (inscrição + mensalidade, etc.).
 */
export function buildCombinedPaymentReminderMessage(input: {
  memberName: string;
  lines: PaymentReminderLine[];
  clubName?: string;
  paymentInstructions?: string | null;
}): string {
  const club = input.clubName?.trim() || getBrandConfig().clubName;
  const lines = input.lines.filter((l) => l.amountCents > 0);
  if (lines.length === 0) {
    return buildPaymentReminderMessage({
      kind: "MONTHLY",
      memberName: input.memberName,
      planName: "",
      period: "",
      amountCents: 0,
      dueDate: todayIso(),
      overdue: false,
      clubName: club,
    });
  }
  if (lines.length === 1) {
    const only = lines[0]!;
    const msg = buildPaymentReminderMessage({ ...only, memberName: input.memberName, clubName: club });
    return appendPaymentInstructions(msg, input.paymentInstructions, club);
  }

  const overdue = lines.some((l) => l.overdue);
  const total = lines.reduce((s, l) => s + l.amountCents, 0);
  const detail = lines
    .map((l) => {
      const label = kindLabelPt(l.kind);
      const ref = l.planName.trim()
        ? `${label} (${l.planName}, ${periodLabelPt(l.period)})`
        : `${label} (${periodLabelPt(l.period)})`;
      return `- ${ref}: ${formatCurrency(l.amountCents)} (venc. ${formatDate(l.dueDate)})`;
    })
    .join("\n");

  const intro = overdue
    ? `Tem os seguintes pagamentos em atraso no valor total de ${formatCurrency(total)}:`
    : `Lembramos os seguintes pagamentos por regularizar (total ${formatCurrency(total)}):`;

  const body = [
    `Olá ${input.memberName},`,
    "",
    intro,
    "",
    detail,
    "",
    `Por favor regularize junto da ${club}. Se já pagou, ignore esta mensagem.`,
    "",
    club,
  ].join("\n");
  return appendPaymentInstructions(body, input.paymentInstructions, club);
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function appendPaymentInstructions(body: string, instructions: string | null | undefined, club: string): string {
  const extra = instructions?.trim();
  if (!extra) return body;
  return `${body}\n\nComo pagar:\n${extra}\n\n${club}`;
}

export function buildPaymentReminderMessage(input: ReminderMessageInput): string {
  const club = input.clubName?.trim() || getBrandConfig().clubName;
  const label = kindLabelPt(input.kind);
  const amount = formatCurrency(input.amountCents);
  const due = formatDate(input.dueDate);

  if (input.overdue) {
    const overdueMsg = [
      `Olá ${input.memberName},`,
      "",
      `A sua ${label} (${input.planName}, período ${input.period}) no valor de ${amount} está em atraso desde ${due}.`,
      "",
      `Por favor regularize o pagamento junto da ${club}. Em caso de dúvida, responda a esta mensagem.`,
      "",
      club,
    ].join("\n");
    return appendPaymentInstructions(overdueMsg, input.paymentInstructions, club);
  }

  const pendingMsg = [
    `Olá ${input.memberName},`,
    "",
    `Lembramos que a sua ${label} (${input.planName}, período ${input.period}) no valor de ${amount} vence a ${due}.`,
    "",
    `Obrigado. ${club}`,
  ].join("\n");
  return appendPaymentInstructions(pendingMsg, input.paymentInstructions, club);
}
