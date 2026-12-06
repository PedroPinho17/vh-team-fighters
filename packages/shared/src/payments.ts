export type PlanKind = "TRAINING" | "MEMBERSHIP";
export type ChargeKind = "REGISTRATION" | "MONTHLY" | "MEMBERSHIP";
export type BillingCycle = "MONTHLY" | "ANNUAL";
export type MemberStatus = "ACTIVE" | "PAUSED" | "LEFT";
export type ChargeStatus = "PENDING" | "PAID" | "PARTIAL" | "WAIVED";
export type PaymentMethod = "CASH" | "MBWAY" | "TRANSFER" | "CARD" | "OTHER";
export type ReminderType = "RECEIPT" | "BEFORE_DUE" | "OVERDUE";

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
};

function formatEurosPt(cents: number): string {
  const whole = Math.trunc(cents / 100);
  const frac = String(Math.abs(cents % 100)).padStart(2, "0");
  return `${whole},${frac} €`;
}

function formatDatePt(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Clean pt-PT WhatsApp / SMS reminder copy (no emojis).
 */
export function buildPaymentReminderMessage(input: ReminderMessageInput): string {
  const club = input.clubName?.trim() || "VH Team Fighters";
  const label =
    input.kind === "MEMBERSHIP"
      ? "quota de sócio"
      : input.kind === "REGISTRATION"
        ? "inscrição"
        : "mensalidade";
  const amount = formatEurosPt(input.amountCents);
  const due = formatDatePt(input.dueDate);

  if (input.overdue) {
    return [
      `Olá ${input.memberName},`,
      "",
      `A sua ${label} (${input.planName}, período ${input.period}) no valor de ${amount} está em atraso desde ${due}.`,
      "",
      `Por favor regularize o pagamento junto da ${club}. Em caso de dúvida, responda a esta mensagem.`,
      "",
      club,
    ].join("\n");
  }

  return [
    `Olá ${input.memberName},`,
    "",
    `Lembramos que a sua ${label} (${input.planName}, período ${input.period}) no valor de ${amount} vence a ${due}.`,
    "",
    `Obrigado. ${club}`,
  ].join("\n");
}
