import { ChargeKind, ReminderType } from "@vh/database";
import { getFormat, periodLabelPt, type EmailTemplateKey } from "@vh/shared";

/** Billing emails: recipient language when stored, otherwise Portuguese. */
const emailFormat = getFormat("pt");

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
  paymentInstructions?: string | null;
  /** Lump-sum receipt lines (one email covering several charges). */
  groupedLines?: Array<{ label: string; amountCents: number }>;
};

export function formatEurosPt(cents: number): string {
  return emailFormat.formatCurrency(cents);
}

export function formatDatePt(isoDate: string): string {
  return emailFormat.formatDate(isoDate);
}

/** Which editable email (Emails) a billing reminder uses, and its variable values. */
export type ReminderTemplate = { key: EmailTemplateKey; vars: Record<string, string> };

const KIND_LABEL: Record<string, string> = {
  [ChargeKind.MEMBERSHIP]: "quota de sócio",
  [ChargeKind.REGISTRATION]: "inscrição",
};

/**
 * Billing email → template key + pt-PT values. The wording itself lives in the templates
 * (@vh/shared defaults, editable in «Emails»); only the facts are computed here.
 */
export function reminderEmailTemplate(input: ReminderEmailInput): ReminderTemplate {
  const tipo = KIND_LABEL[input.kind] ?? "mensalidade";
  const plano = input.planName.trim() || tipo.charAt(0).toUpperCase() + tipo.slice(1);
  const periodo = periodLabelPt(input.period);
  const referencia = `${plano}, período ${periodo}`;
  const amount = formatEurosPt(input.amountCents);
  const vencimento = formatDatePt(input.dueDate);
  const base = { nome: input.memberName, tipo, plano, periodo, referencia, vencimento };
  if (input.clubName?.trim()) Object.assign(base, { clube: input.clubName.trim() });
  if (input.paymentInstructions?.trim()) {
    Object.assign(base, { instrucoes: input.paymentInstructions.trim() });
  }

  if (input.type === ReminderType.RECEIPT) {
    const remaining = input.remainingCents ?? 0;
    if (input.groupedLines && input.groupedLines.length > 1) {
      return {
        key: "payment_receipt_grouped",
        vars: {
          ...base,
          valor_pago: amount,
          detalhe: input.groupedLines.map((l) => `- ${l.label}: ${formatEurosPt(l.amountCents)}`).join("\n"),
          situacao:
            remaining > 0
              ? `Ainda se encontra em dívida o valor total de ${formatEurosPt(remaining)}.`
              : "As cobranças abrangidas encontram-se totalmente regularizadas.",
        },
      };
    }
    return {
      key: "payment_receipt",
      vars: {
        ...base,
        valor_pago: amount,
        valor_em_falta: formatEurosPt(remaining),
        situacao:
          remaining > 0
            ? `Ainda se encontra em dívida o valor de ${formatEurosPt(remaining)}, com vencimento a ${vencimento}.`
            : "A cobrança encontra-se totalmente regularizada.",
      },
    };
  }
  return {
    key: input.type === ReminderType.BEFORE_DUE ? "payment_before_due" : "payment_overdue",
    vars: { ...base, valor: amount },
  };
}
