import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import type { Queue } from "bullmq";
import { DataSource, Repository } from "typeorm";
import {
  ChargeKind,
  Notification,
  NotificationAudience,
  NotificationChannel,
  NotificationRecipient,
  NotificationRecipientChannel,
  NotificationRecipientStatus,
  SiteSettings,
} from "@vh/database";
import {
  notificationTemplate,
  perAthleteVariablesIn,
  periodsLabelPt,
  plural,
  renderNotificationTemplate,
  unknownVariablesIn,
  waMeLink,
  waMeShareLink,
  type NotificationVariables,
} from "@vh/shared";
import { AuditService } from "../billing/audit.service";
import { assertBillingEnabled, enabledChargeKinds } from "../billing/module-access";
import { todayLisbonDateString } from "../billing/billing.utils";
import { RedisRateLimiter } from "../common/rate-limit";
import { ModulesService } from "../modules/modules.service";
import { RedisService } from "../redis/redis.service";
import { formatDatePt, formatEurosPt } from "../reminders/reminder-email";
import {
  EMAIL_REMINDERS_QUEUE,
  NOTIFICATION_EMAIL_JOB,
  REMINDER_JOB_OPTIONS,
  type NotificationEmailJobData,
} from "../reminders/reminders.constants";
import { PUSH_JOB_OPTIONS, PUSH_NOTIFICATION_JOB, PUSH_QUEUE, type PushNotificationJobData } from "../push/push.constants";
import { PushService } from "../push/push.service";
import type {
  CreateNotificationDto,
  NotificationAudienceDto,
  NotificationPreviewDto,
} from "./notifications.dto";
import { contactsOf, type AudienceMember, type MemberContactRow } from "./notification-contacts";

export type Actor = { id?: string | null; role?: string | null };

/** At most this many people per notification (a club, not a mailing list). */
export const MAX_AUDIENCE = 1000;
/** Creates per admin per window (BullMQ jobs and audit rows are not free). */
export const CREATE_RATE_LIMIT = { limit: 10, windowMs: 10 * 60 * 1000 } as const;
export const DEDUPE_WINDOW_MS = 24 * 60 * 60 * 1000;
const DEFAULT_CLUB = "VH Team Fighters";
const PAYMENT_AUDIENCES = [NotificationAudience.UNPAID, NotificationAudience.OVERDUE];
const PAYMENT_TEMPLATES = ["payment_reminder", "payment_overdue"];

export { contactsOf, type AudienceMember } from "./notification-contacts";

type MemberRow = MemberContactRow;

type DebtRow = { memberId: string; period: string; dueDate: string; remainingCents: string | number };

export type MemberDebt = { remainingCents: number; periods: string[]; earliestDue: string | null };

export function channelsOf(channel: NotificationChannel): {
  email: boolean;
  whatsapp: boolean;
  group: boolean;
} {
  return {
    email: channel === NotificationChannel.EMAIL || channel === NotificationChannel.EMAIL_AND_WHATSAPP,
    whatsapp:
      channel === NotificationChannel.WHATSAPP || channel === NotificationChannel.EMAIL_AND_WHATSAPP,
    group: channel === NotificationChannel.WHATSAPP_GROUP,
  };
}

/** Who gets what: email / WhatsApp, and who is left out for lack of a contact. */
export function audienceCounts(members: AudienceMember[], channel: NotificationChannel) {
  const ch = channelsOf(channel);
  const noEmail = ch.email ? members.filter((m) => !m.email) : [];
  const noPhone = ch.whatsapp ? members.filter((m) => !m.phone) : [];
  return {
    total: members.length,
    email: ch.email ? members.length - noEmail.length : 0,
    whatsapp: ch.whatsapp ? members.length - noPhone.length : 0,
    skippedNoEmail: noEmail.map((m) => ({ id: m.id, fullName: m.fullName })),
    skippedNoPhone: noPhone.map((m) => ({ id: m.id, fullName: m.fullName })),
  };
}

/**
 * Allowed recipient status changes. EMAIL rows move only through the mail worker; the admin
 * drives the WhatsApp queue: opened in WhatsApp, marked as sent, or undone back to the queue.
 */
export function canTransition(
  channel: NotificationRecipientChannel,
  from: NotificationRecipientStatus,
  to: NotificationRecipientStatus,
): boolean {
  if (channel !== NotificationRecipientChannel.WHATSAPP) return false;
  const S = NotificationRecipientStatus;
  const allowed: Partial<Record<NotificationRecipientStatus, NotificationRecipientStatus[]>> = {
    [S.QUEUED]: [S.OPENED, S.MARKED_SENT],
    [S.OPENED]: [S.OPENED, S.MARKED_SENT, S.QUEUED],
    [S.MARKED_SENT]: [S.QUEUED, S.OPENED],
  };
  return (allowed[from] ?? []).includes(to);
}

/** The group channel never carries per-athlete data (privacy / RGPD). */
export function assertGroupMessageAllowed(templateKey: string, subject: string | undefined, body: string) {
  if (templateKey !== "general") {
    throw new BadRequestException(
      "No grupo do WhatsApp só é possível enviar um «Aviso geral»: os lembretes de pagamento são individuais.",
    );
  }
  const found = perAthleteVariablesIn(subject, body);
  if (found.length) {
    throw new BadRequestException(
      `No grupo do WhatsApp não podem ser usadas variáveis de cada atleta (${found
        .map((v) => `{${v}}`)
        .join(", ")}): a mensagem é vista por todos.`,
    );
  }
}

/** pt-PT values of the {variables} for one member. */
export function variablesFor(
  member: Pick<AudienceMember, "fullName">,
  debt: MemberDebt | undefined,
  clube: string,
  paymentInstructions?: string | null,
): NotificationVariables {
  const vars: NotificationVariables = {
    nome: member.fullName,
    valor_em_falta: formatEurosPt(debt?.remainingCents ?? 0),
    periodo: periodsLabelPt(debt?.periods ?? []),
    vencimento: debt?.earliestDue ? formatDatePt(debt.earliestDue) : "",
    clube,
    instrucoes: "",
  };
  const instrucoes = paymentInstructions?.trim();
  if (instrucoes) {
    vars.instrucoes = `Como pagar:\n${instrucoes}`;
  }
  return vars;
}

@Injectable()
export class NotificationsService implements OnModuleInit {
  private limiter!: RedisRateLimiter;

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Notification) private readonly notifications: Repository<Notification>,
    @InjectRepository(NotificationRecipient)
    private readonly recipients: Repository<NotificationRecipient>,
    @InjectRepository(SiteSettings) private readonly siteSettings: Repository<SiteSettings>,
    @InjectQueue(EMAIL_REMINDERS_QUEUE) private readonly queue: Queue,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(RedisService) private readonly redis: RedisService,
    @InjectQueue(PUSH_QUEUE) private readonly pushQueue: Queue,
    @Inject(PushService) private readonly push: PushService,
  ) {}

  /**
   * Members reachable with «Notificação na app»: their contact email belongs to an active
   * backoffice user with a device. Empty when push is off (no VAPID keys).
   */
  private async pushReachable(members: AudienceMember[]): Promise<Set<string>> {
    const out = new Set<string>();
    if (!this.push.isEnabled() || !members.length) return out;
    const users = await this.push.usersWithDevicesByEmail(members.map((m) => m.email ?? "").filter(Boolean));
    for (const m of members) {
      if (m.email && users.has(m.email.trim().toLowerCase())) out.add(m.id);
    }
    return out;
  }

  onModuleInit(): void {
    this.limiter = new RedisRateLimiter(
      this.redis.client,
      CREATE_RATE_LIMIT.limit,
      CREATE_RATE_LIMIT.windowMs,
      "rl:notifications-create",
    );
  }

  /** Counts, who is left out, duplicates and a sample message. Sends nothing. */
  async preview(dto: NotificationPreviewDto) {
    const flags = await assertBillingEnabled(this.modules);
    const emailAvailable = await this.modules.isEnabled("email_reminders");
    const pushAvailable = this.push.isEnabled();
    const ch = channelsOf(dto.channel);
    const groupName = await this.whatsappGroupName();
    if (ch.group) {
      const club = await this.clubName();
      const body = dto.body ?? "";
      return {
        emailAvailable,
        pushAvailable,
        whatsappGroupName: groupName,
        counts: { total: 0, email: 0, whatsapp: 0, push: 0, skippedNoEmail: [], skippedNoPhone: [] },
        excludedArchivedCount: 0,
        recipients: [],
        duplicates: [],
        perAthleteVariables: perAthleteVariablesIn(dto.subject, body),
        unknownVariables: unknownVariablesIn(dto.subject, body),
        sample: body ? { fullName: null, subject: null, body: renderNotificationTemplate(body, { clube: club }) } : null,
      };
    }
    const { members, excludedArchivedCount } = await this.resolveAudience(dto.audience, flags);
    const reachable = await this.pushReachable(members);
    const counts = { ...audienceCounts(members, dto.channel), push: dto.push ? reachable.size : 0 };
    const duplicates = await this.recentPaymentNotices(members, dto.audience, dto.templateKey);
    let sample: { fullName: string; subject: string | null; body: string } | null = null;
    if (members.length && (dto.body || dto.subject)) {
      const first = members[0];
      const [debts, club, paymentInstructions] = await Promise.all([
        this.debtsFor([first.id], dto.audience, flags),
        this.clubName(),
        this.paymentInstructions(),
      ]);
      const vars = variablesFor(first, debts.get(first.id), club, paymentInstructions);
      sample = {
        fullName: first.fullName,
        subject: ch.email && dto.subject ? renderNotificationTemplate(dto.subject, vars) : null,
        body: renderNotificationTemplate(dto.body ?? "", vars),
      };
    }
    return {
      emailAvailable,
      pushAvailable,
      whatsappGroupName: groupName,
      counts,
      /** Members with a device, whether or not the extra channel is ticked. */
      pushReachable: reachable.size,
      /** Explicit memberIds with status LEFT that were dropped (never notified). */
      excludedArchivedCount,
      recipients: members.map((m) => ({
        id: m.id,
        fullName: m.fullName,
        hasEmail: Boolean(m.email),
        hasPhone: Boolean(m.phone),
        hasPush: reachable.has(m.id),
      })),
      duplicates,
      perAthleteVariables: [],
      unknownVariables: unknownVariablesIn(dto.subject, dto.body),
      sample,
    };
  }

  async create(
    dto: CreateNotificationDto,
    actor: Actor,
    opts?: { skipBillingGate?: boolean },
  ) {
    const flags = opts?.skipBillingGate
      ? {
          payments: await this.modules.isEnabled("payments"),
          membership: await this.modules.isEnabled("membership"),
        }
      : await assertBillingEnabled(this.modules);
    if (!(await this.limiter.allow(actor.id ?? "anonymous"))) {
      throw new HttpException(
        "Demasiadas notificações seguidas. Espera uns minutos antes de enviar outra.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const template = notificationTemplate(dto.templateKey);
    if (!template) throw new BadRequestException("Modelo de mensagem inválido.");
    const body = dto.body.trim();
    if (!body) throw new BadRequestException("Escreve a mensagem.");
    const ch = channelsOf(dto.channel);
    const subject = ch.email ? dto.subject?.trim() || null : null;
    if (ch.email && !subject) throw new BadRequestException("Indica o assunto do email.");
    if (ch.email && !(await this.modules.isEnabled("email_reminders"))) {
      throw new BadRequestException(
        "O envio de emails está desativado (módulo «Lembretes por email»). Ativa-o em Módulos ou escolhe só WhatsApp.",
      );
    }
    const unknown = unknownVariablesIn(subject, body);
    if (unknown.length) {
      throw new BadRequestException(
        `Variáveis desconhecidas: ${unknown.map((v) => `{${v}}`).join(", ")}.`,
      );
    }
    const club = await this.clubName();
    const paymentInstructions = await this.paymentInstructions();

    if (ch.group) {
      assertGroupMessageAllowed(dto.templateKey, dto.subject, body);
      const saved = await this.notifications.save(
        this.notifications.create({
          channel: NotificationChannel.WHATSAPP_GROUP,
          audienceType: NotificationAudience.WHATSAPP_GROUP,
          audienceParams: {},
          templateKey: dto.templateKey,
          subject: null,
          bodyTemplate: body,
          createdByUserId: actor.id ?? null,
        }),
      );
      await this.recordAudit(saved, actor, { group: true });
      return { ...(await this.detail(saved.id, opts)), excludedArchivedCount: 0 };
    }

    if (dto.audience.type === NotificationAudience.WHATSAPP_GROUP) {
      throw new BadRequestException("Este público só existe para o grupo do WhatsApp.");
    }
    const { members, excludedArchivedCount } = await this.resolveAudience(dto.audience, flags);
    if (!members.length) throw new BadRequestException("Não há destinatários para este público.");
    const debts = await this.debtsFor(
      members.map((m) => m.id),
      dto.audience,
      flags,
    );

    // «Notificação na app» is an extra: only for members with a device, never a reason to skip.
    const reachable = dto.push ? await this.pushReachable(members) : new Set<string>();
    if (dto.push && !this.push.isEnabled()) {
      throw new BadRequestException("As notificações no dispositivo não estão configuradas neste servidor.");
    }
    const pushTitle = template.label;
    const rows: Array<Partial<NotificationRecipient>> = [];
    let pushCount = 0;
    let emailCount = 0;
    let whatsappCount = 0;
    let skippedCount = 0;
    for (const m of members) {
      const vars = variablesFor(m, debts.get(m.id), club, paymentInstructions);
      const renderedBody = renderNotificationTemplate(body, vars);
      if (ch.email) {
        const ok = Boolean(m.email);
        if (ok) emailCount += 1;
        else skippedCount += 1;
        rows.push({
          memberId: m.id,
          channel: NotificationRecipientChannel.EMAIL,
          status: ok ? NotificationRecipientStatus.QUEUED : NotificationRecipientStatus.SKIPPED,
          destination: m.email,
          renderedSubject: subject ? renderNotificationTemplate(subject, vars).slice(0, 300) : null,
          renderedBody,
          error: ok ? null : "Sem email",
        });
      }
      if (ch.whatsapp) {
        const ok = Boolean(m.phone);
        if (ok) whatsappCount += 1;
        else skippedCount += 1;
        rows.push({
          memberId: m.id,
          channel: NotificationRecipientChannel.WHATSAPP,
          status: ok ? NotificationRecipientStatus.QUEUED : NotificationRecipientStatus.SKIPPED,
          destination: m.phone,
          renderedSubject: null,
          renderedBody,
          error: ok ? null : "Sem telefone válido",
        });
      }
      if (reachable.has(m.id) && m.email) {
        pushCount += 1;
        rows.push({
          memberId: m.id,
          channel: NotificationRecipientChannel.PUSH,
          status: NotificationRecipientStatus.QUEUED,
          destination: m.email.trim().toLowerCase(),
          renderedSubject: (subject ? renderNotificationTemplate(subject, vars) : pushTitle).slice(0, 300),
          renderedBody,
          error: null,
        });
      }
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const notificationRepo = manager.getRepository(Notification);
      const recipientRepo = manager.getRepository(NotificationRecipient);
      const notification = await notificationRepo.save(
        notificationRepo.create({
          channel: dto.channel,
          audienceType: dto.audience.type,
          audienceParams: this.audienceParams(dto.audience),
          templateKey: dto.templateKey,
          subject,
          bodyTemplate: body,
          createdByUserId: actor.id ?? null,
          emailCount,
          whatsappCount,
          skippedCount,
        }),
      );
      await recipientRepo.save(
        rows.map((r) => recipientRepo.create({ ...r, notificationId: notification.id })),
      );
      return notification;
    });

    // One job per email / push recipient, after the commit (the workers read the row).
    const queued = await this.recipients.find({
      where: {
        notificationId: saved.id,
        channel: NotificationRecipientChannel.EMAIL,
        status: NotificationRecipientStatus.QUEUED,
      },
      select: ["id"],
    });
    if (pushCount) {
      const pushRows = await this.recipients.find({
        where: {
          notificationId: saved.id,
          channel: NotificationRecipientChannel.PUSH,
          status: NotificationRecipientStatus.QUEUED,
        },
        select: ["id"],
      });
      for (const r of pushRows) {
        const data: PushNotificationJobData = { recipientId: r.id };
        await this.pushQueue.add(PUSH_NOTIFICATION_JOB, data, { ...PUSH_JOB_OPTIONS, jobId: `push-${r.id}` });
      }
    }
    for (const r of queued) {
      const data: NotificationEmailJobData = { recipientId: r.id };
      await this.queue.add(NOTIFICATION_EMAIL_JOB, data, {
        ...REMINDER_JOB_OPTIONS,
        jobId: `notification-${r.id}`,
      });
    }
    await this.recordAudit(saved, actor, {
      emailCount,
      whatsappCount,
      pushCount,
      skippedCount,
      excludedArchivedCount,
    });
    return { ...(await this.detail(saved.id, opts)), excludedArchivedCount };
  }

  async list(page = 1, limit = 20) {
    await assertBillingEnabled(this.modules);
    const take = Math.min(Math.max(limit, 1), 100);
    const skip = (Math.max(page, 1) - 1) * take;
    const [items, total] = await this.notifications.findAndCount({
      relations: { createdBy: true },
      order: { createdAt: "DESC" },
      take,
      skip,
    });
    const ids = items.map((n) => n.id);
    const pending = new Map<string, number>();
    if (ids.length) {
      const raw: Array<{ notificationId: string; pending: string }> = await this.recipients
        .createQueryBuilder("r")
        .select("r.notificationId", "notificationId")
        .addSelect("COUNT(*)", "pending")
        .where("r.notificationId IN (:...ids)", { ids })
        .andWhere("r.channel = :wa", { wa: NotificationRecipientChannel.WHATSAPP })
        .andWhere("r.status IN (:...open)", {
          open: [NotificationRecipientStatus.QUEUED, NotificationRecipientStatus.OPENED],
        })
        .groupBy("r.notificationId")
        .getRawMany();
      for (const r of raw) pending.set(r.notificationId, Number(r.pending));
    }
    return {
      items: items.map((n) => ({
        ...this.summary(n),
        whatsappPending: pending.get(n.id) ?? 0,
      })),
      total,
      page: Math.max(page, 1),
      limit: take,
    };
  }

  async detail(id: string, opts?: { skipBillingGate?: boolean }) {
    if (!opts?.skipBillingGate) await assertBillingEnabled(this.modules);
    const n = await this.notifications.findOne({ where: { id }, relations: { createdBy: true } });
    if (!n) throw new NotFoundException("Notificação não encontrada.");
    const recipients = await this.recipients.find({
      where: { notificationId: id },
      relations: { member: true },
      order: { createdAt: "ASC" },
    });
    const club = await this.clubName();
    const groupMessage =
      n.channel === NotificationChannel.WHATSAPP_GROUP
        ? renderNotificationTemplate(n.bodyTemplate, { clube: club })
        : null;
    return {
      ...this.summary(n),
      bodyTemplate: n.bodyTemplate,
      groupMessage,
      groupShareLink: groupMessage ? waMeShareLink(groupMessage) : null,
      whatsappGroupName: await this.whatsappGroupName(),
      recipients: recipients
        .map((r) => ({
          id: r.id,
          memberId: r.memberId,
          fullName: r.member?.fullName ?? "—",
          channel: r.channel,
          status: r.status,
          destination: r.destination,
          renderedSubject: r.renderedSubject,
          renderedBody: r.renderedBody,
          error: r.error,
          sentAt: r.sentAt,
          openedAt: r.openedAt,
          whatsappLink:
            r.channel === NotificationRecipientChannel.WHATSAPP && r.destination
              ? waMeLink(r.destination, r.renderedBody)
              : null,
        }))
        .sort((a, b) => a.fullName.localeCompare(b.fullName, "pt")),
    };
  }

  async updateRecipientStatus(
    notificationId: string,
    recipientId: string,
    status: NotificationRecipientStatus,
    actor: Actor,
  ) {
    await assertBillingEnabled(this.modules);
    const row = await this.recipients.findOneBy({ id: recipientId, notificationId });
    if (!row) throw new NotFoundException("Destinatário não encontrado.");
    if (!canTransition(row.channel, row.status, status)) {
      throw new BadRequestException(
        row.channel === NotificationRecipientChannel.EMAIL
          ? "O estado dos emails é atualizado automaticamente pelo envio."
          : "Não é possível mudar este destinatário para esse estado.",
      );
    }
    const now = new Date();
    const patch: Pick<Partial<NotificationRecipient>, "status" | "openedAt" | "sentAt"> = { status };
    if (status === NotificationRecipientStatus.OPENED) patch.openedAt = row.openedAt ?? now;
    if (status === NotificationRecipientStatus.MARKED_SENT) patch.sentAt = now;
    if (status === NotificationRecipientStatus.QUEUED) patch.sentAt = null;
    await this.recipients.update({ id: row.id }, patch);
    if (status === NotificationRecipientStatus.MARKED_SENT) {
      await this.audit.record({
        actorUserId: actor.id ?? null,
        actorRole: actor.role ?? null,
        action: "NOTIFICATION_WHATSAPP_MARKED_SENT",
        entityType: "NotificationRecipient",
        entityId: row.id,
        metadata: { notificationId, memberId: row.memberId },
      });
    }
    return { ...row, ...patch };
  }

  /** Recent notifications for the read-only assistant tool (no message bodies, no contacts). */
  async recentForAssistant(limit = 10) {
    const rows = await this.notifications.find({
      relations: { createdBy: true },
      order: { createdAt: "DESC" },
      take: Math.min(Math.max(limit, 1), 20),
    });
    return rows.map((n) => this.summary(n));
  }

  // ── internals ────────────────────────────────────────────────────────────

  private summary(n: Notification) {
    return {
      id: n.id,
      createdAt: n.createdAt,
      createdBy: n.createdBy?.name ?? n.createdBy?.email ?? null,
      channel: n.channel,
      audienceType: n.audienceType,
      audienceParams: n.audienceParams ?? {},
      templateKey: n.templateKey,
      templateLabel: notificationTemplate(n.templateKey)?.label ?? n.templateKey,
      subject: n.subject,
      emailCount: n.emailCount,
      whatsappCount: n.whatsappCount,
      skippedCount: n.skippedCount,
    };
  }

  private audienceParams(audience: NotificationAudienceDto): Record<string, unknown> {
    const params: Record<string, unknown> = {};
    if (audience.type === NotificationAudience.MEMBERS) params.memberIds = this.uniq(audience.memberIds);
    if (audience.type === NotificationAudience.MODALITIES) params.modalityIds = this.uniq(audience.modalityIds);
    if (PAYMENT_AUDIENCES.includes(audience.type)) params.period = audience.period?.trim() || null;
    return params;
  }

  private uniq(ids?: string[]): string[] {
    return [...new Set((ids ?? []).map((id) => id.trim()).filter(Boolean))];
  }

  private async recordAudit(n: Notification, actor: Actor, extra: Record<string, unknown>) {
    await this.audit.record({
      actorUserId: actor.id ?? null,
      actorRole: actor.role ?? null,
      action: "NOTIFICATION_CREATED",
      entityType: "Notification",
      entityId: n.id,
      metadata: {
        channel: n.channel,
        audienceType: n.audienceType,
        audienceParams: n.audienceParams,
        templateKey: n.templateKey,
        ...extra,
      },
    });
  }

  private async clubName(): Promise<string> {
    const [row] = await this.siteSettings.find({ order: { createdAt: "ASC" }, take: 1 });
    return row?.clubName?.trim() || DEFAULT_CLUB;
  }

  private async whatsappGroupName(): Promise<string | null> {
    const rows: Array<{ whatsappGroupName: string | null }> = await this.dataSource.query(
      `SELECT "whatsappGroupName" FROM "BillingSettings" WHERE id = 'default'`,
    );
    return rows?.[0]?.whatsappGroupName?.trim() || null;
  }

  private async paymentInstructions(): Promise<string | null> {
    const rows: Array<{ paymentInstructions: string | null }> = await this.dataSource.query(
      `SELECT "paymentInstructions" FROM "BillingSettings" WHERE id = 'default'`,
    );
    return rows?.[0]?.paymentInstructions?.trim() || null;
  }

  private kinds(flags: { payments: boolean; membership: boolean }): ChargeKind[] {
    return enabledChargeKinds(flags);
  }

  /**
   * People of an audience, with their contacts, sorted by name.
   * Broadcast targets and explicit memberIds only include ACTIVE athletes
   * (PAUSED and LEFT are never notified). LEFT among explicit IDs are counted
   * in excludedArchivedCount so the UI can warn the admin.
   */
  async resolveAudience(
    audience: NotificationAudienceDto,
    flags: { payments: boolean; membership: boolean },
  ): Promise<{ members: AudienceMember[]; excludedArchivedCount: number }> {
    const select = `SELECT m.id, m."fullName", m.email, m."guardianEmail", m.phone, m."guardianPhone" FROM "Member" m`;
    const order = `ORDER BY m."fullName" ASC LIMIT ${MAX_AUDIENCE + 1}`;
    let rows: MemberRow[];
    let excludedArchivedCount = 0;
    switch (audience.type) {
      case NotificationAudience.MEMBERS: {
        const ids = this.uniq(audience.memberIds);
        if (!ids.length) throw new BadRequestException("Escolhe pelo menos um atleta.");
        // Same ACTIVE-only rule as the other audiences; count LEFT separately for the UI.
        const [activeRows, leftRows]: [MemberRow[], Array<{ count: string | number }>] = await Promise.all([
          this.dataSource.query(
            `${select} WHERE m.id = ANY($1) AND m.status = 'ACTIVE' ${order}`,
            [ids],
          ),
          this.dataSource.query(
            `SELECT COUNT(*)::int AS count FROM "Member" m WHERE m.id = ANY($1) AND m.status = 'LEFT'`,
            [ids],
          ),
        ]);
        rows = activeRows;
        excludedArchivedCount = Number(leftRows?.[0]?.count ?? 0);
        break;
      }
      case NotificationAudience.ACTIVE_ATHLETES:
        rows = await this.dataSource.query(
          `${select} WHERE m."isAthlete" = true AND m.status = 'ACTIVE' ${order}`,
        );
        break;
      case NotificationAudience.MODALITIES: {
        const ids = this.uniq(audience.modalityIds);
        if (!ids.length) throw new BadRequestException("Escolhe pelo menos uma modalidade.");
        rows = await this.dataSource.query(
          `${select} WHERE m."isAthlete" = true AND m.status = 'ACTIVE' AND EXISTS (
             SELECT 1 FROM "MemberModality" mm
             WHERE mm."memberId" = m.id AND mm."endedAt" IS NULL AND mm."modalityId" = ANY($1)
           ) ${order}`,
          [ids],
        );
        break;
      }
      case NotificationAudience.UNPAID:
      case NotificationAudience.OVERDUE: {
        const kinds = this.kinds(flags);
        const params: unknown[] = [kinds];
        let where = `c."memberId" = m.id AND c.status IN ('PENDING', 'PARTIAL') AND c.kind::text = ANY($1)`;
        const period = audience.period?.trim();
        if (period) {
          params.push(period);
          where += ` AND c.period = $${params.length}`;
        }
        if (audience.type === NotificationAudience.OVERDUE) {
          params.push(todayLisbonDateString());
          where += ` AND c."dueDate" < $${params.length}`;
        }
        rows = await this.dataSource.query(
          `${select} WHERE m.status = 'ACTIVE' AND EXISTS (SELECT 1 FROM "Charge" c WHERE ${where}) ${order}`,
          params,
        );
        break;
      }
      default:
        throw new BadRequestException("Público inválido.");
    }
    if (rows.length > MAX_AUDIENCE) {
      throw new BadRequestException(
        `O público tem mais de ${plural(MAX_AUDIENCE, "pessoa", "pessoas")}. Escolhe um público mais pequeno.`,
      );
    }
    return { members: rows.map(contactsOf), excludedArchivedCount };
  }

  /**
   * What each member owes, for {valor_em_falta}, {periodo} and {vencimento}. Payment
   * audiences count only the charges they were picked for (period / overdue); any other
   * audience counts every open charge.
   */
  async debtsFor(
    memberIds: string[],
    audience: NotificationAudienceDto,
    flags: { payments: boolean; membership: boolean },
  ): Promise<Map<string, MemberDebt>> {
    const out = new Map<string, MemberDebt>();
    const kinds = this.kinds(flags);
    if (!memberIds.length || !kinds.length) return out;
    const params: unknown[] = [memberIds, kinds];
    let where = `c."memberId" = ANY($1) AND c.status IN ('PENDING', 'PARTIAL') AND c.kind::text = ANY($2)`;
    if (PAYMENT_AUDIENCES.includes(audience.type)) {
      const period = audience.period?.trim();
      if (period) {
        params.push(period);
        where += ` AND c.period = $${params.length}`;
      }
      if (audience.type === NotificationAudience.OVERDUE) {
        params.push(todayLisbonDateString());
        where += ` AND c."dueDate" < $${params.length}`;
      }
    }
    const rows: DebtRow[] = await this.dataSource.query(
      `SELECT c."memberId" AS "memberId", c.period, c."dueDate"::text AS "dueDate",
              GREATEST(c."amountCents" - COALESCE(SUM(p."amountCents"), 0), 0) AS "remainingCents"
       FROM "Charge" c
       LEFT JOIN "Payment" p ON p."chargeId" = c.id
       WHERE ${where}
       GROUP BY c.id
       ORDER BY c."dueDate" ASC`,
      params,
    );
    for (const r of rows ?? []) {
      const remaining = Number(r.remainingCents);
      if (remaining <= 0) continue;
      const d = out.get(r.memberId) ?? { remainingCents: 0, periods: [], earliestDue: null };
      d.remainingCents += remaining;
      if (!d.periods.includes(r.period)) d.periods.push(r.period);
      const due = String(r.dueDate).slice(0, 10);
      if (!d.earliestDue || due < d.earliestDue) d.earliestDue = due;
      out.set(r.memberId, d);
    }
    return out;
  }

  /**
   * People who already got a payment notification for the same period in the last 24 h
   * (a warning, not a block).
   */
  async recentPaymentNotices(
    members: AudienceMember[],
    audience: NotificationAudienceDto,
    templateKey?: string,
  ): Promise<Array<{ memberId: string; fullName: string; sentAt: string }>> {
    const isPayment =
      PAYMENT_AUDIENCES.includes(audience.type) || (templateKey ? PAYMENT_TEMPLATES.includes(templateKey) : false);
    if (!isPayment || !members.length) return [];
    const period = PAYMENT_AUDIENCES.includes(audience.type) ? audience.period?.trim() || null : null;
    const since = new Date(Date.now() - DEDUPE_WINDOW_MS);
    const rows: Array<{ memberId: string; createdAt: Date | string }> = await this.dataSource.query(
      `SELECT r."memberId" AS "memberId", MAX(r."createdAt") AS "createdAt"
       FROM "NotificationRecipient" r
       INNER JOIN "Notification" n ON n.id = r."notificationId"
       WHERE r."memberId" = ANY($1)
         AND r."createdAt" >= $2
         AND r.status NOT IN ('SKIPPED', 'FAILED')
         AND (n."audienceType" IN ('UNPAID', 'OVERDUE') OR n."templateKey" = ANY($3))
         AND (n."audienceParams"->>'period') IS NOT DISTINCT FROM $4
       GROUP BY r."memberId"`,
      [members.map((m) => m.id), since, PAYMENT_TEMPLATES, period],
    );
    const names = new Map(members.map((m) => [m.id, m.fullName]));
    return (rows ?? []).map((r) => ({
      memberId: r.memberId,
      fullName: names.get(r.memberId) ?? "—",
      sentAt: new Date(r.createdAt).toISOString(),
    }));
  }
}
