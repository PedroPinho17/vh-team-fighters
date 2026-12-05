import { ChargeKind, ReminderType } from "@vh/database";

export type ReminderEmailInput = {
  type: ReminderType;
  kind: ChargeKind;
  memberName: string;
  planName: string;
  period: string;
  dueDate: string;
  /** Amount of the payment (RECEIPT) or the amount still due (BEFORE_DUE / OVERDUE). */
  amountCents: number;
  /** RECEIPT only: amount still due after the payment (0 when fully paid). */
  remainingCents?: number;
  clubName?: string;
  /** Lump-sum receipt lines (one email covering several charges). */
  groupedLines?: Array<{ label: string; amountCents: number }>;
};

export type ReminderEmail = { subject: string; text: string; html: string };

export function formatEurosPt(cents: number): string {
  const whole = Math.trunc(cents / 100);
  const frac = String(Math.abs(cents % 100)).padStart(2, "0");
  return `${whole},${frac} €`;
}

export function formatDatePt(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : isoDate;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Plain + HTML pt-PT copy for billing emails (no emojis). */
export function buildReminderEmail(input: ReminderEmailInput): ReminderEmail {
  const club = input.clubName?.trim() || "VH Team Fighters";
  const label =
    input.kind === ChargeKind.MEMBERSHIP
      ? "quota de sócio"
      : input.kind === ChargeKind.REGISTRATION
        ? "inscrição"
        : "mensalidade";
  const amount = formatEurosPt(input.amountCents);
  const due = formatDatePt(input.dueDate);
  const ref = `${input.planName}, período ${input.period}`;

  let subject: string;
  let lines: string[];

  if (input.type === ReminderType.RECEIPT) {
    const remaining = input.remainingCents ?? 0;
    if (input.groupedLines && input.groupedLines.length > 1) {
      subject = `Recibo de pagamento - ${club}`;
      const detail = input.groupedLines
        .map((l) => `- ${l.label}: ${formatEurosPt(l.amountCents)}`)
        .join("\n");
      lines = [
        `Olá ${input.memberName},`,
        `Confirmamos a receção do pagamento de ${amount}, distribuído da seguinte forma:`,
        detail,
        remaining > 0
          ? `Ainda se encontra em dívida o valor total de ${formatEurosPt(remaining)}.`
          : "As cobranças abrangidas encontram-se totalmente regularizadas.",
        "Obrigado.",
      ];
    } else {
      subject = `Recibo de pagamento - ${input.planName} (${input.period})`;
      lines = [
        `Olá ${input.memberName},`,
        `Confirmamos a receção do pagamento de ${amount} referente à sua ${label} (${ref}).`,
        remaining > 0
          ? `Ainda se encontra em dívida o valor de ${formatEurosPt(remaining)}, com vencimento a ${due}.`
          : "A cobrança encontra-se totalmente regularizada.",
        "Obrigado.",
      ];
    }
  } else if (input.type === ReminderType.BEFORE_DUE) {
    subject = `Lembrete: ${label} com vencimento a ${due}`;
    lines = [
      `Olá ${input.memberName},`,
      `Lembramos que a sua ${label} (${ref}) no valor de ${amount} vence a ${due}.`,
      "Se já efetuou o pagamento, por favor ignore esta mensagem.",
      "Obrigado.",
    ];
  } else {
    subject = `Pagamento em atraso: ${label} de ${input.period}`;
    lines = [
      `Olá ${input.memberName},`,
      `A sua ${label} (${ref}) no valor de ${amount} está em atraso desde ${due}.`,
      `Por favor regularize o pagamento junto da ${club}. Se já efetuou o pagamento, por favor ignore esta mensagem.`,
      "Obrigado.",
    ];
  }

  const text = [...lines, club].join("\n\n");
  const html =
    `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#111;line-height:1.5">` +
    lines.map((l) => `<p>${escapeHtml(l)}</p>`).join("") +
    `<p style="margin-top:24px"><strong>${escapeHtml(club)}</strong></p></div>`;
  return { subject, text, html };
}
