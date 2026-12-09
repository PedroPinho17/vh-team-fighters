import {
  NOTIFICATION_TEMPLATES,
  perAthleteVariablesIn,
  periodLabelPt,
  plural,
  type NotificationTemplate,
} from "@vh/shared";
import { formatDate, formatDateTime } from "@/lib/format";

export type NotificationChannel = "EMAIL" | "WHATSAPP" | "EMAIL_AND_WHATSAPP" | "WHATSAPP_GROUP";
export type NotificationAudienceType =
  | "MEMBERS"
  | "UNPAID"
  | "OVERDUE"
  | "ACTIVE_ATHLETES"
  | "MODALITIES"
  | "WHATSAPP_GROUP";
export type RecipientChannel = "EMAIL" | "WHATSAPP" | "PUSH";
export type RecipientStatus = "QUEUED" | "SENT" | "FAILED" | "OPENED" | "MARKED_SENT" | "SKIPPED";

export type AudienceInput = {
  type: NotificationAudienceType;
  memberIds?: string[];
  modalityIds?: string[];
  period?: string;
};

export type PersonRef = { id: string; fullName: string };

export type NotificationPreview = {
  emailAvailable: boolean;
  /** Web Push configured on the server (VAPID keys). */
  pushAvailable?: boolean;
  /** Members whose contact email has a device with notifications on. */
  pushReachable?: number;
  whatsappGroupName: string | null;
  counts: {
    total: number;
    email: number;
    whatsapp: number;
    /** «Notificação na app» rows that will be created (0 unless ticked). */
    push?: number;
    skippedNoEmail: PersonRef[];
    skippedNoPhone: PersonRef[];
  };
  /** Explicit memberIds with status LEFT dropped server-side (never notified). */
  excludedArchivedCount?: number;
  recipients: Array<{ id: string; fullName: string; hasEmail: boolean; hasPhone: boolean; hasPush?: boolean }>;
  duplicates: Array<{ memberId: string; fullName: string; sentAt: string }>;
  perAthleteVariables: string[];
  unknownVariables: string[];
  sample: { fullName: string | null; subject: string | null; body: string } | null;
};

/** Notice when archived (LEFT) athletes were removed from the recipient list. */
export function archivedRemovedNotice(count: number): string {
  if (count <= 0) return "";
  if (count === 1) return "1 atleta arquivado foi retirado dos destinatários.";
  return `${count} atletas arquivados foram retirados dos destinatários.`;
}

export type NotificationRecipientRow = {
  id: string;
  memberId: string;
  fullName: string;
  channel: RecipientChannel;
  status: RecipientStatus;
  destination: string | null;
  renderedSubject: string | null;
  renderedBody: string;
  error: string | null;
  sentAt: string | null;
  openedAt: string | null;
  whatsappLink: string | null;
};

export type NotificationSummary = {
  id: string;
  createdAt: string;
  createdBy: string | null;
  channel: NotificationChannel;
  audienceType: NotificationAudienceType;
  audienceParams: { memberIds?: string[]; modalityIds?: string[]; period?: string | null };
  templateKey: string;
  templateLabel: string;
  subject: string | null;
  emailCount: number;
  whatsappCount: number;
  skippedCount: number;
  whatsappPending?: number;
};

export type NotificationDetail = NotificationSummary & {
  bodyTemplate: string;
  groupMessage: string | null;
  groupShareLink: string | null;
  whatsappGroupName: string | null;
  recipients: NotificationRecipientRow[];
};

export const CHANNEL_OPTIONS: ReadonlyArray<{ value: NotificationChannel; label: string; hint: string }> = [
  { value: "EMAIL", label: "Email", hint: "Enviado automaticamente, um email por atleta." },
  {
    value: "WHATSAPP",
    label: "WhatsApp",
    hint: "Abres cada conversa no WhatsApp e carregas em enviar. Nada sai sem ti.",
  },
  { value: "EMAIL_AND_WHATSAPP", label: "Email e WhatsApp", hint: "Os dois: email automático e lista do WhatsApp." },
  {
    value: "WHATSAPP_GROUP",
    label: "Grupo do WhatsApp do clube",
    hint: "Uma só mensagem para o grupo. Só avisos gerais, sem dados de cada atleta.",
  },
];

export const CHANNEL_LABEL: Record<NotificationChannel, string> = {
  EMAIL: "Email",
  WHATSAPP: "WhatsApp",
  EMAIL_AND_WHATSAPP: "Email e WhatsApp",
  WHATSAPP_GROUP: "Grupo do WhatsApp",
};

export const AUDIENCE_OPTIONS: ReadonlyArray<{
  value: Exclude<NotificationAudienceType, "WHATSAPP_GROUP">;
  label: string;
}> = [
  { value: "MEMBERS", label: "Atleta específico" },
  { value: "UNPAID", label: "Todos com pagamento em falta" },
  { value: "OVERDUE", label: "Só em atraso" },
  { value: "ACTIVE_ATHLETES", label: "Todos os atletas ativos" },
  { value: "MODALITIES", label: "Por modalidade" },
];

export const AUDIENCE_LABEL: Record<NotificationAudienceType, string> = {
  MEMBERS: "Atletas escolhidos",
  UNPAID: "Pagamento em falta",
  OVERDUE: "Em atraso",
  ACTIVE_ATHLETES: "Todos os atletas ativos",
  MODALITIES: "Por modalidade",
  WHATSAPP_GROUP: "Grupo do clube",
};

export const STATUS_LABEL: Record<RecipientStatus, string> = {
  QUEUED: "Na fila",
  SENT: "Enviado",
  FAILED: "Falhou",
  OPENED: "Aberto",
  MARKED_SENT: "Enviado",
  SKIPPED: "Sem contacto",
};

export const STATUS_TONE: Record<RecipientStatus, string> = {
  QUEUED: "border-line-strong text-cream/80",
  SENT: "border-emerald-400/40 bg-emerald-500/10 text-emerald-100",
  FAILED: "border-red-400/40 bg-red-500/10 text-red-200",
  OPENED: "border-amber-400/40 bg-amber-500/10 text-amber-100",
  MARKED_SENT: "border-emerald-400/40 bg-emerald-500/10 text-emerald-100",
  SKIPPED: "border-line text-muted",
};

export const STEPS = ["Canal", "Destinatários", "Mensagem", "Resumo"] as const;
export type Step = 0 | 1 | 2 | 3;

export function isGroup(channel: NotificationChannel): boolean {
  return channel === "WHATSAPP_GROUP";
}

export function usesEmail(channel: NotificationChannel): boolean {
  return channel === "EMAIL" || channel === "EMAIL_AND_WHATSAPP";
}

export function usesWhatsapp(channel: NotificationChannel): boolean {
  return channel === "WHATSAPP" || channel === "EMAIL_AND_WHATSAPP";
}

/** The group channel has no «Destinatários» step. */
export function nextStep(step: Step, channel: NotificationChannel): Step {
  if (step === 0 && isGroup(channel)) return 2;
  return Math.min(step + 1, 3) as Step;
}

export function previousStep(step: Step, channel: NotificationChannel): Step {
  if (step === 2 && isGroup(channel)) return 0;
  return Math.max(step - 1, 0) as Step;
}

export function visibleSteps(channel: NotificationChannel): Step[] {
  return isGroup(channel) ? [0, 2, 3] : [0, 1, 2, 3];
}

/** Templates offered for a channel: the group only takes «Aviso geral». */
export function templatesFor(channel: NotificationChannel): readonly NotificationTemplate[] {
  return isGroup(channel) ? NOTIFICATION_TEMPLATES.filter((t) => !t.payment) : NOTIFICATION_TEMPLATES;
}

/** Template that fits the audience: payment audiences start on a payment reminder. */
export function defaultTemplateKey(channel: NotificationChannel, audience: NotificationAudienceType): string {
  if (isGroup(channel)) return "general";
  if (audience === "OVERDUE") return "payment_overdue";
  if (audience === "UNPAID") return "payment_reminder";
  return "general";
}

/** Problem with the audience step, or null when it can go on. */
export function audienceError(audience: AudienceInput): string | null {
  if (audience.type === "MEMBERS" && !audience.memberIds?.length) return "Escolhe pelo menos um atleta.";
  if (audience.type === "MODALITIES" && !audience.modalityIds?.length) return "Escolhe pelo menos uma modalidade.";
  if ((audience.type === "UNPAID" || audience.type === "OVERDUE") && audience.period?.trim()) {
    if (!/^\d{4}(-\d{2})?$/.test(audience.period.trim())) return "Período inválido (AAAA-MM ou AAAA).";
  }
  return null;
}

/** Problems with the message step (pt-PT), empty when it can go on. */
export function messageErrors(input: {
  channel: NotificationChannel;
  subject: string;
  body: string;
}): { subject?: string; body?: string } {
  const out: { subject?: string; body?: string } = {};
  if (!input.body.trim()) out.body = "Escreve a mensagem.";
  else if (input.body.length > 4000) out.body = "A mensagem tem no máximo 4000 caracteres.";
  if (usesEmail(input.channel)) {
    if (!input.subject.trim()) out.subject = "Indica o assunto do email.";
    else if (input.subject.length > 200) out.subject = "O assunto tem no máximo 200 caracteres.";
  }
  if (isGroup(input.channel)) {
    const found = perAthleteVariablesIn(input.body);
    if (found.length) {
      out.body = `No grupo não podem ser usadas variáveis de cada atleta (${found
        .map((v) => `{${v}}`)
        .join(", ")}): a mensagem é vista por todos.`;
    }
  }
  return out;
}

/** Insert `{variable}` at the caret (or replace the selection); returns the new caret too. */
export function insertAtCaret(
  text: string,
  insert: string,
  selectionStart: number | null | undefined,
  selectionEnd: number | null | undefined,
): { text: string; caret: number } {
  const start = selectionStart ?? text.length;
  const end = selectionEnd ?? start;
  const next = text.slice(0, start) + insert + text.slice(end);
  return { text: next, caret: start + insert.length };
}

/** Typical WhatsApp limit is far above this; past it the message is hard to read on a phone. */
export const WHATSAPP_SOFT_LIMIT = 1000;

export function whatsappCountLabel(length: number): string {
  const base = plural(length, "carácter", "caracteres");
  return length > WHATSAPP_SOFT_LIMIT ? `${base} (mensagem longa para WhatsApp)` : base;
}

/** «3 de 12» progress of the WhatsApp queue (skipped people do not count). */
export function whatsappProgress(rows: Pick<NotificationRecipientRow, "channel" | "status">[]): {
  done: number;
  total: number;
  label: string;
} {
  const queue = rows.filter((r) => r.channel === "WHATSAPP" && r.status !== "SKIPPED");
  const done = queue.filter((r) => r.status === "MARKED_SENT").length;
  return { done, total: queue.length, label: `${done} de ${queue.length}` };
}

export function audienceSummary(audience: AudienceInput, names: { members?: PersonRef[]; modalities?: string[] } = {}): string {
  switch (audience.type) {
    case "MEMBERS": {
      const list = names.members ?? [];
      if (list.length === 1) return list[0].fullName;
      return plural(list.length || audience.memberIds?.length || 0, "atleta escolhido", "atletas escolhidos");
    }
    case "UNPAID":
      return audience.period?.trim()
        ? `Pagamento em falta em ${periodLabelPt(audience.period.trim())}`
        : "Pagamento em falta (todos os períodos)";
    case "OVERDUE":
      return audience.period?.trim()
        ? `Em atraso em ${periodLabelPt(audience.period.trim())}`
        : "Em atraso (todos os períodos)";
    case "ACTIVE_ATHLETES":
      return "Todos os atletas ativos";
    case "MODALITIES":
      return names.modalities?.length ? `Modalidades: ${names.modalities.join(", ")}` : "Por modalidade";
    case "WHATSAPP_GROUP":
      return "Grupo do WhatsApp do clube";
  }
}

/** History line: «Pagamento em falta (dezembro de 2026)». */
export function historyAudienceLabel(n: Pick<NotificationSummary, "audienceType" | "audienceParams">): string {
  const base = AUDIENCE_LABEL[n.audienceType];
  const period = n.audienceParams?.period;
  if (period && (n.audienceType === "UNPAID" || n.audienceType === "OVERDUE")) {
    return `${base} (${periodLabelPt(period)})`;
  }
  if (n.audienceType === "MEMBERS" && n.audienceParams?.memberIds?.length) {
    return `${base} (${n.audienceParams.memberIds.length})`;
  }
  return base;
}

export function historyTotalsLabel(n: Pick<NotificationSummary, "channel" | "emailCount" | "whatsappCount" | "skippedCount">): string {
  if (n.channel === "WHATSAPP_GROUP") return "1 mensagem para o grupo";
  const parts: string[] = [];
  if (usesEmail(n.channel)) parts.push(plural(n.emailCount, "email", "emails"));
  if (usesWhatsapp(n.channel)) parts.push(`${n.whatsappCount} WhatsApp`);
  if (n.skippedCount > 0) parts.push(`${n.skippedCount} sem contacto`);
  return parts.join(" · ");
}

export function formatDateTimePt(iso: string): string {
  return formatDateTime(iso);
}

/** Contacts the athlete has (own or guardian's), as the API resolves them. */
export type RecipientContacts = { hasEmail: boolean; hasPhone: boolean };

/** One charge shown on top of «Enviar notificação» when it is opened from a payments row. */
export type NotificationChargeContext = {
  kindLabel: string;
  /** «dezembro de 2026», «2026» or «Avulsa». */
  periodLabel: string;
  /** What is left to pay, «35,00 €». */
  remainingLabel: string;
  /** «08/12/2026». */
  dueLabel: string;
  isOverdue: boolean;
  /** «Pendente», «Parcial», «Em atraso». */
  statusLabel: string;
};

export const NO_EMAIL_REASON = "Este atleta não tem email (nem o encarregado de educação).";
export const NO_PHONE_REASON = "Este atleta não tem telemóvel válido (nem o encarregado de educação).";

/**
 * Why a channel cannot be picked for this send, or null. `contacts` is only known when the
 * modal is opened for one athlete (payments row); the email module rule always applies.
 */
export function channelUnavailableReason(
  channel: NotificationChannel,
  opts: { emailAvailable: boolean; contacts?: RecipientContacts | null },
): string | null {
  if (usesEmail(channel) && !opts.emailAvailable) {
    return "O envio de emails está desligado (módulo «Lembretes por email»).";
  }
  if (opts.contacts) {
    if (usesEmail(channel) && !opts.contacts.hasEmail) return NO_EMAIL_REASON;
    if (usesWhatsapp(channel) && !opts.contacts.hasPhone) return NO_PHONE_REASON;
  }
  return null;
}

/** First channel that can be used (email, then WhatsApp, then both); null if none. */
export function firstAvailableChannel(opts: {
  emailAvailable: boolean;
  contacts?: RecipientContacts | null;
}): NotificationChannel | null {
  const order: NotificationChannel[] = ["EMAIL", "WHATSAPP", "EMAIL_AND_WHATSAPP"];
  return order.find((c) => channelUnavailableReason(c, opts) === null) ?? null;
}

/** Why the «Enviar notificação» row action is off for an athlete, or null when it can be used. */
export function rowNotifyDisabledReason(
  member: Partial<RecipientContacts> | null | undefined,
  emailAvailable: boolean,
): string | null {
  if (!member) return "Esta cobrança não tem atleta associado.";
  if (member.hasPhone) return null;
  if (!member.hasEmail) return "Sem email nem telemóvel na ficha do atleta.";
  if (!emailAvailable) {
    return "Sem telemóvel, e o envio de emails está desligado (módulo «Lembretes por email»).";
  }
  return null;
}

/** «Último aviso: 08/12/2026» (Lisbon date of the last notification), or null. */
export function lastNotifiedLabel(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = formatDate(iso);
  if (date === "—") return null;
  return `Último aviso: ${date}`;
}
