import { normalizeWhatsAppDigits } from "./payments";

/** Values for the {variables} of a notification, already formatted in pt-PT. */
export type NotificationVariables = {
  nome: string;
  valor_em_falta: string;
  periodo: string;
  vencimento: string;
  clube: string;
  /** Instruções de pagamento (IBAN, MB WAY, etc.) quando definidas. */
  instrucoes?: string;
};

export type NotificationVariableKey = keyof NotificationVariables;

export const NOTIFICATION_VARIABLES: ReadonlyArray<{ key: NotificationVariableKey; label: string }> = [
  { key: "nome", label: "Nome do atleta" },
  { key: "valor_em_falta", label: "Valor em falta" },
  { key: "periodo", label: "Período" },
  { key: "vencimento", label: "Data de vencimento" },
  { key: "clube", label: "Nome do clube" },
  { key: "instrucoes", label: "Como pagar (instruções)" },
];

/**
 * Variables that identify a person or what they owe. Never allowed in the club's WhatsApp
 * group: a group message must not reveal who owes money (privacy / RGPD).
 */
export const PER_ATHLETE_VARIABLES: readonly NotificationVariableKey[] = [
  "nome",
  "valor_em_falta",
  "periodo",
  "vencimento",
];

export type NotificationTemplateKey = "payment_reminder" | "payment_overdue" | "general";

export type NotificationTemplate = {
  key: NotificationTemplateKey;
  label: string;
  subject: string;
  body: string;
  /** Payment templates need a payment audience (they talk about what is owed). */
  payment: boolean;
};

export const NOTIFICATION_TEMPLATES: readonly NotificationTemplate[] = [
  {
    key: "payment_reminder",
    label: "Lembrete de pagamento",
    subject: "Lembrete de pagamento - {clube}",
    body: [
      "Olá {nome},",
      "",
      "Lembramos que tem {valor_em_falta} por pagar referente a {periodo}, com vencimento a {vencimento}.",
      "",
      "Se já efetuou o pagamento, ignore esta mensagem.",
      "",
      "{instrucoes}",
      "Obrigado,",
      "{clube}",
    ].join("\n"),
    payment: true,
  },
  {
    key: "payment_overdue",
    label: "Pagamento em atraso",
    subject: "Pagamento em atraso - {clube}",
    body: [
      "Olá {nome},",
      "",
      "O pagamento de {valor_em_falta} referente a {periodo} está em atraso desde {vencimento}.",
      "",
      "Por favor regularize a situação junto do clube. Se já efetuou o pagamento, ignore esta mensagem.",
      "",
      "{instrucoes}",
      "Obrigado,",
      "{clube}",
    ].join("\n"),
    payment: true,
  },
  {
    key: "general",
    label: "Aviso geral",
    subject: "Aviso - {clube}",
    body: "",
    payment: false,
  },
];

export function notificationTemplate(key: string): NotificationTemplate | undefined {
  return NOTIFICATION_TEMPLATES.find((t) => t.key === key);
}

const VARIABLE_RE = /\{([a-z_]+)\}/g;

/** Every {variable} used in the text (known or not), in order of first appearance. */
export function templateVariables(text: string): string[] {
  const out: string[] = [];
  for (const match of text.matchAll(VARIABLE_RE)) {
    if (!out.includes(match[1])) out.push(match[1]);
  }
  return out;
}

/** Per-athlete variables found in the texts: must be empty for the WhatsApp group. */
export function perAthleteVariablesIn(...texts: Array<string | null | undefined>): NotificationVariableKey[] {
  const found = new Set<NotificationVariableKey>();
  for (const text of texts) {
    for (const name of templateVariables(text ?? "")) {
      if ((PER_ATHLETE_VARIABLES as readonly string[]).includes(name)) {
        found.add(name as NotificationVariableKey);
      }
    }
  }
  return [...found];
}

/** Unknown {variables}, to flag typos before sending. */
export function unknownVariablesIn(...texts: Array<string | null | undefined>): string[] {
  const known = NOTIFICATION_VARIABLES.map((v) => v.key) as string[];
  const out = new Set<string>();
  for (const text of texts) {
    for (const name of templateVariables(text ?? "")) if (!known.includes(name)) out.add(name);
  }
  return [...out];
}

/** Replace known {variables}; unknown ones are left as typed so the admin can see them. */
export function renderNotificationTemplate(
  text: string,
  vars: Partial<NotificationVariables>,
): string {
  return text.replace(VARIABLE_RE, (whole, name: string) => {
    const value = (vars as Record<string, string | undefined>)[name];
    return value === undefined ? whole : value;
  });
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

/** "2026-12" → "dezembro de 2026"; "2026" → "2026"; "INSCRICAO" → "inscrição". */
export function periodLabelPt(period: string): string {
  const monthly = /^(\d{4})-(\d{2})$/.exec(period);
  if (monthly) {
    const month = MONTHS_PT[Number(monthly[2]) - 1];
    if (month) return `${month} de ${monthly[1]}`;
  }
  if (period === "INSCRICAO") return "inscrição";
  if (period.startsWith("AVULSA")) return "cobrança avulsa";
  return period;
}

/** Several periods: "novembro de 2026 e dezembro de 2026". */
export function periodsLabelPt(periods: string[]): string {
  const labels = [...new Set(periods)].sort().map(periodLabelPt);
  if (labels.length <= 1) return labels[0] ?? "";
  return `${labels.slice(0, -1).join(", ")} e ${labels[labels.length - 1]}`;
}

/**
 * Phone to E.164 with Portugal (+351) as the default country: "912 345 678" →
 * "+351912345678". Null when it cannot be a WhatsApp number (counts as «sem telefone»).
 */
export function toE164(phone: string | null | undefined): string | null {
  const digits = normalizeWhatsAppDigits(phone);
  return digits ? `+${digits}` : null;
}

/** Click-to-chat link for one person (wa.me needs the digits without "+"). */
export function waMeLink(e164: string, text: string): string {
  const digits = e164.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/** Link with no number: WhatsApp asks which chat or group to send it to. */
export function waMeShareLink(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
