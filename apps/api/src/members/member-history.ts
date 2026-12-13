import {
  ChargeKind,
  ChargeStatus,
  MemberStatus,
  PaymentMethod,
  ReminderSendStatus,
  ReminderType,
} from "@vh/database";

/** Timeline entry returned by `GET /api/admin/members/:id/history`. */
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

export type MemberHistoryMeta = Record<string, string | number | boolean | null>;

export type MemberHistoryEntry = {
  id: string;
  timestamp: string;
  type: MemberHistoryType;
  title: string;
  detail?: string;
  amountCents?: number;
  meta?: MemberHistoryMeta;
};

export const HISTORY_DEFAULT_LIMIT = 100;
export const HISTORY_MAX_LIMIT = 200;

/** `?limit=` → 1..200 (default 100). Garbage falls back to the default. */
export function parseHistoryLimit(raw: unknown): number {
  const n = typeof raw === "number" ? raw : Number.parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(n) || n < 1) return HISTORY_DEFAULT_LIMIT;
  return Math.min(Math.floor(n), HISTORY_MAX_LIMIT);
}

/** Audit actions written for a member's own record (see MembersService.patch / remove). */
export const MEMBER_AUDIT_ACTIONS = {
  CREATED: "MEMBER_CREATED",
  UPDATED: "MEMBER_UPDATED",
  ARCHIVED: "MEMBER_ARCHIVED",
  PERMANENTLY_DELETED: "MEMBER_PERMANENTLY_DELETED",
} as const;

/**
 * Member fields whose *names* (never values) are recorded on MEMBER_UPDATED, with their
 * pt-PT label. Personal data (email, phone, NIF…) is never copied into the audit trail.
 */
export const MEMBER_FIELD_LABEL: Record<string, string> = {
  fullName: "Nome",
  email: "Email",
  phone: "Telefone",
  nif: "NIF",
  birthDate: "Data de nascimento",
  guardianName: "Nome do encarregado",
  guardianPhone: "Telefone do encarregado",
  guardianEmail: "Email do encarregado",
  isAthlete: "Perfil de atleta",
  isMember: "Perfil de sócio",
  memberNumber: "Número de sócio",
  status: "Estado",
  trainingPlanId: "Plano de treino",
  membershipPlanId: "Plano de quota",
  personId: "Ligação a lutador / treinador",
  notes: "Notas internas",
  joinedAt: "Data de entrada",
  photoKey: "Fotografia",
  address: "Morada",
  modalities: "Modalidades",
  monthlyFeeCents: "Mensalidade definida à mão",
};

const MEMBER_STATUS_LABEL: Record<string, string> = {
  [MemberStatus.ACTIVE]: "Ativo",
  [MemberStatus.PAUSED]: "Em pausa",
  [MemberStatus.LEFT]: "Saiu",
};

const CHARGE_STATUS_LABEL: Record<string, string> = {
  [ChargeStatus.PENDING]: "Pendente",
  [ChargeStatus.PAID]: "Pago",
  [ChargeStatus.PARTIAL]: "Parcial",
  [ChargeStatus.WAIVED]: "Isento",
};

const PAYMENT_METHOD_LABEL: Record<string, string> = {
  [PaymentMethod.CASH]: "Dinheiro",
  [PaymentMethod.MBWAY]: "MB Way",
  [PaymentMethod.TRANSFER]: "Transferência",
  [PaymentMethod.CARD]: "Cartão",
  [PaymentMethod.OTHER]: "Outro",
};

const KIND_LABEL: Record<string, string> = {
  [ChargeKind.REGISTRATION]: "Inscrição",
  [ChargeKind.MONTHLY]: "Mensalidade",
  [ChargeKind.MEMBERSHIP]: "Quota",
};

const REMINDER_TITLE: Record<string, { sent: string; failed: string }> = {
  [ReminderType.RECEIPT]: {
    sent: "Recibo enviado por email",
    failed: "Falha no envio do recibo por email",
  },
  [ReminderType.BEFORE_DUE]: {
    sent: "Lembrete de pagamento enviado",
    failed: "Falha no envio do lembrete de pagamento",
  },
  [ReminderType.OVERDUE]: {
    sent: "Aviso de pagamento em atraso enviado",
    failed: "Falha no envio do aviso de pagamento em atraso",
  },
};

// ── inputs (plain rows; the service loads them) ────────────────────────────

export type HistoryMember = {
  id: string;
  isAthlete: boolean;
  isMember: boolean;
  joinedAt: string | null;
  createdAt: Date;
  enrollmentId: string | null;
};

export type HistoryCharge = {
  id: string;
  planId: string | null;
  kind: ChargeKind;
  period: string;
  amountCents: number;
  dueDate: string;
  status: ChargeStatus;
  waivedReason: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type HistoryPayment = {
  id: string;
  chargeId: string;
  amountCents: number;
  method: PaymentMethod;
  paidAt: Date;
  reference: string | null;
};

export type HistoryReminder = {
  id: string;
  chargeId: string;
  type: ReminderType;
  status: ReminderSendStatus;
  sentAt: Date;
};

export type HistoryAudit = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  actorRole: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
};

export type HistorySources = {
  member: HistoryMember;
  charges: HistoryCharge[];
  payments: HistoryPayment[];
  reminders: HistoryReminder[];
  audits: HistoryAudit[];
  /** Plan id → name (for charges and plan changes). */
  planNames: Map<string, string>;
};

// ── formatting helpers ─────────────────────────────────────────────────────

/** "2026-03-08" → "08/03/2026". */
export function formatDatePt(iso: string | null | undefined): string {
  if (!iso) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

function iso(date: Date | string): string {
  return (date instanceof Date ? date : new Date(date)).toISOString();
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function chargeLabel(charge: HistoryCharge | undefined, planNames: Map<string, string>): string {
  if (!charge) return "Cobrança";
  const plan =
    (charge.planId ? planNames.get(charge.planId) : null) ??
    KIND_LABEL[charge.kind] ??
    "Cobrança";
  return `${plan} (${charge.period})`;
}

function planName(id: unknown, planNames: Map<string, string>): string {
  if (typeof id !== "string" || !id) return "sem plano";
  return planNames.get(id) ?? "plano removido";
}

function statusLabel(value: unknown): string {
  return typeof value === "string" ? (MEMBER_STATUS_LABEL[value] ?? value) : "—";
}

function profileLabel(member: HistoryMember): string {
  if (member.isAthlete && member.isMember) return "atleta e sócio";
  return member.isMember ? "sócio" : "atleta";
}

/** Registration time: the record's creation, or the (back-dated) joining date. */
function registeredAt(member: HistoryMember): string {
  const created = iso(member.createdAt);
  if (!member.joinedAt || created.slice(0, 10) <= member.joinedAt.slice(0, 10)) return created;
  return `${member.joinedAt.slice(0, 10)}T00:00:00.000Z`;
}

// ── builder ────────────────────────────────────────────────────────────────

/**
 * Merge every source into one chronological timeline (newest first), capped at `limit`.
 * Only ids, labels, amounts and admin-entered reasons are exposed: never emails, error
 * messages from the mail transport, actor ids or other secrets.
 */
export function buildMemberHistory(src: HistorySources, limit: number): MemberHistoryEntry[] {
  const { member, planNames } = src;
  const chargeById = new Map(src.charges.map((c) => [c.id, c]));
  const entries: MemberHistoryEntry[] = [];

  entries.push({
    id: `member:${member.id}:registered`,
    timestamp: registeredAt(member),
    type: "REGISTERED",
    title: `Registo como ${profileLabel(member)}`,
    detail: member.joinedAt ? `Data de entrada: ${formatDatePt(member.joinedAt)}` : undefined,
  });

  const conversionAudited = src.audits.some((a) => a.action === "ENROLLMENT_CONVERTED");
  if (member.enrollmentId && !conversionAudited) {
    entries.push({
      id: `member:${member.id}:converted`,
      timestamp: iso(member.createdAt),
      type: "CONVERTED",
      title: "Inscrição convertida em atleta",
      detail: "Criado a partir de uma inscrição recebida no site.",
    });
  }

  const waiveAudited = new Set(
    src.audits.filter((a) => a.action === "CHARGE_WAIVED").map((a) => a.entityId),
  );
  for (const c of src.charges) {
    entries.push({
      id: `charge:${c.id}`,
      timestamp: iso(c.createdAt),
      type: "CHARGE",
      title: `Cobrança emitida: ${chargeLabel(c, planNames)}`,
      detail: `Vence a ${formatDatePt(c.dueDate)} · Estado atual: ${CHARGE_STATUS_LABEL[c.status] ?? c.status}`,
      amountCents: c.amountCents,
      meta: { chargeId: c.id, kind: c.kind, period: c.period, status: c.status },
    });
    // Waived before audit logging existed: fall back to the charge's last update.
    if (c.status === ChargeStatus.WAIVED && !waiveAudited.has(c.id)) {
      entries.push({
        id: `charge:${c.id}:waived`,
        timestamp: iso(c.updatedAt),
        type: "WAIVED",
        title: `Cobrança dispensada: ${chargeLabel(c, planNames)}`,
        detail: c.waivedReason ? `Motivo: ${c.waivedReason}` : undefined,
        amountCents: c.amountCents,
        meta: { chargeId: c.id, kind: c.kind, period: c.period },
      });
    }
  }

  for (const p of src.payments) {
    const charge = chargeById.get(p.chargeId);
    entries.push({
      id: `payment:${p.id}`,
      timestamp: iso(p.paidAt),
      type: "PAYMENT",
      title: `Pagamento recebido (${PAYMENT_METHOD_LABEL[p.method] ?? p.method})`,
      detail: [chargeLabel(charge, planNames), p.reference ? `Ref.: ${p.reference}` : null]
        .filter(Boolean)
        .join(" · "),
      amountCents: p.amountCents,
      meta: { paymentId: p.id, chargeId: p.chargeId, method: p.method },
    });
  }

  for (const r of src.reminders) {
    const titles = REMINDER_TITLE[r.type] ?? { sent: "Email enviado", failed: "Falha no envio de email" };
    const failed = r.status === ReminderSendStatus.FAILED;
    entries.push({
      id: `reminder:${r.id}`,
      timestamp: iso(r.sentAt),
      type: "REMINDER",
      title: failed ? titles.failed : titles.sent,
      detail: chargeLabel(chargeById.get(r.chargeId), planNames),
      meta: { chargeId: r.chargeId, reminderType: r.type, failed },
    });
  }

  for (const a of src.audits) {
    const entry = auditEntry(a, chargeById, planNames);
    if (entry) entries.push(entry);
  }

  entries.sort((x, y) =>
    x.timestamp === y.timestamp ? x.id.localeCompare(y.id) : x.timestamp < y.timestamp ? 1 : -1,
  );
  return entries.slice(0, limit);
}

function auditEntry(
  a: HistoryAudit,
  chargeById: Map<string, HistoryCharge>,
  planNames: Map<string, string>,
): MemberHistoryEntry | null {
  const md = a.metadata ?? {};
  const base = { id: `audit:${a.id}`, timestamp: iso(a.createdAt) };
  const actor: MemberHistoryMeta = { actorRole: a.actorRole ?? null };

  switch (a.action) {
    case "ENROLLMENT_CONVERTED":
      return {
        ...base,
        type: "CONVERTED",
        title: "Inscrição convertida em atleta",
        detail: "Criado a partir de uma inscrição recebida no site.",
        meta: actor,
      };
    case "CHARGE_WAIVED": {
      const charge = a.entityId ? chargeById.get(a.entityId) : undefined;
      const reason = str(md.waivedReason);
      const legacy = str(md.waiverReason) === "LEGACY";
      return {
        ...base,
        type: "WAIVED",
        title: legacy
          ? "Inscrição marcada como anterior à app"
          : `Cobrança dispensada: ${chargeLabel(charge, planNames)}`,
        detail: legacy
          ? "Não é cobrada nem conta como receita."
          : reason
            ? `Motivo: ${reason}`
            : undefined,
        amountCents: charge?.amountCents,
        meta: { ...actor, chargeId: a.entityId },
      };
    }
    case "REGISTRATION_LEGACY_UNDONE": {
      const after = (md.after ?? {}) as Record<string, unknown>;
      return {
        ...base,
        type: "CHARGE",
        title: "Inscrição deixou de ser anterior à app",
        detail: "Volta a estar por pagar.",
        amountCents: num(after.amountCents),
        meta: { ...actor, chargeId: a.entityId },
      };
    }
    case "PAYMENT_VOIDED": {
      const chargeId = str(md.chargeId);
      const charge = chargeId ? chargeById.get(chargeId) : undefined;
      const method = str(md.method);
      return {
        ...base,
        type: "PAYMENT_VOIDED",
        title: `Pagamento anulado${method ? ` (${PAYMENT_METHOD_LABEL[method] ?? method})` : ""}`,
        detail: chargeLabel(charge, planNames),
        amountCents: num(md.amountCents),
        meta: { ...actor, paymentId: a.entityId, chargeId },
      };
    }
    case MEMBER_AUDIT_ACTIONS.ARCHIVED:
      return {
        ...base,
        type: "STATUS_CHANGE",
        title: `Estado alterado: ${statusLabel(md.statusFrom)} → ${statusLabel(md.statusTo)}`,
        detail: "Registo arquivado (tem histórico financeiro).",
        meta: actor,
      };
    case MEMBER_AUDIT_ACTIONS.UPDATED: {
      const fields = Array.isArray(md.fields)
        ? md.fields.filter((f): f is string => typeof f === "string")
        : [];
      const details: string[] = [];
      if (fields.includes("trainingPlanId")) {
        details.push(
          `Plano de treino: ${planName(md.trainingPlanFrom, planNames)} → ${planName(md.trainingPlanTo, planNames)}`,
        );
      }
      if (fields.includes("membershipPlanId")) {
        details.push(
          `Plano de quota: ${planName(md.membershipPlanFrom, planNames)} → ${planName(md.membershipPlanTo, planNames)}`,
        );
      }
      const others = fields
        .filter((f) => !["status", "trainingPlanId", "membershipPlanId"].includes(f))
        .map((f) => MEMBER_FIELD_LABEL[f] ?? f);
      if (others.length) details.push(`Campos alterados: ${others.join(", ")}`);

      if (fields.includes("status")) {
        return {
          ...base,
          type: "STATUS_CHANGE",
          title: `Estado alterado: ${statusLabel(md.statusFrom)} → ${statusLabel(md.statusTo)}`,
          detail: details.join(" · ") || undefined,
          meta: actor,
        };
      }
      return {
        ...base,
        type: "UPDATED",
        title: details.some((d) => d.startsWith("Plano")) ? "Plano alterado" : "Ficha atualizada",
        detail: details.join(" · ") || undefined,
        meta: actor,
      };
    }
    case "MEMBER_PUBLICATION_CONSENT_GRANTED":
      return {
        ...base,
        type: "UPDATED",
        title: "Autorização de publicação registada",
        detail:
          str(md.role) === "GUARDIAN"
            ? "Dada pelo encarregado de educação."
            : "Dada pelo próprio atleta.",
        meta: actor,
      };
    case "MEMBER_PUBLICATION_CONSENT_REVOKED":
      return {
        ...base,
        type: "UPDATED",
        title: "Autorização de publicação retirada",
        detail: "As graduações deixam de aparecer no site.",
        meta: actor,
      };
    case "MEMBER_GDPR_EXPORT":
      return {
        ...base,
        type: "UPDATED",
        title: "Dados pessoais exportados (RGPD)",
        detail: str(md.format) === "csv" ? "Ficheiro CSV." : "Ficheiro JSON.",
        meta: actor,
      };
    case "MEMBER_ANONYMISED":
      return {
        ...base,
        type: "UPDATED",
        title: "Atleta anonimizado (RGPD)",
        detail: "Dados pessoais apagados; o histórico financeiro mantém-se.",
        meta: actor,
      };
    default:
      return null;
  }
}
