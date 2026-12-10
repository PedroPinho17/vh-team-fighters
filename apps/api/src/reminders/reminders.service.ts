import { Inject, Injectable } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { InjectRepository } from "@nestjs/typeorm";
import { Queue } from "bullmq";
import { In, Repository } from "typeorm";
import {
  Charge,
  ChargeStatus,
  MemberStatus,
  ReminderLog,
  ReminderSendStatus,
  ReminderType,
} from "@vh/database";
import { AuditService } from "../billing/audit.service";
import { BillingAutomationService } from "../billing/billing-automation.service";
import { addDaysIsoDate, todayLisbonDateString } from "../billing/billing.utils";
import { enabledChargeKinds } from "../billing/module-access";
import { addReplacingTerminalJob } from "../common/queue-job";
import { ModulesService } from "../modules/modules.service";
import {
  EMAIL_REMINDERS_QUEUE,
  REMINDER_JOB_OPTIONS,
  type ReminderJobData,
} from "./reminders.constants";
import { RunRemindersDto } from "./reminders.dto";

export { EMAIL_REMINDERS_QUEUE };

export function addDaysUtc(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

@Injectable()
export class RemindersService {
  constructor(
    @InjectRepository(Charge) private readonly charges: Repository<Charge>,
    @InjectRepository(ReminderLog) private readonly logs: Repository<ReminderLog>,
    @InjectQueue(EMAIL_REMINDERS_QUEUE) private readonly queue: Queue,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(BillingAutomationService) private readonly billing: BillingAutomationService,
  ) {}

  /**
   * Enqueue BEFORE_DUE / OVERDUE e-mails for unpaid charges. Each (charge, type)
   * is sent at most once: a SENT ReminderLog row suppresses further reminders.
   */
  async run(dto: RunRemindersDto, actor: { id?: string | null; role?: string | null } = {}) {
    const settings = await this.billing.getSettings();
    const daysBeforeDue = dto.daysBeforeDue ?? settings.daysBeforeDueReminder;
    const graceDays = settings.graceDaysBeforeOverdue;
    const daysAfterOverdue = settings.daysAfterOverdueReminder;
    const dryRun = dto.dryRun ?? false;
    const today = todayLisbonDateString();
    const beforeDueTarget = addDaysUtc(today, daysBeforeDue);

    const [payments, membership] = await Promise.all([
      this.modules.isEnabled("payments"),
      this.modules.isEnabled("membership"),
    ]);
    // Charge.kind is a ChargeKind (REGISTRATION / MONTHLY / MEMBERSHIP), never a PlanKind:
    // filtering by "TRAINING" made Postgres reject the whole query.
    const kinds = enabledChargeKinds({ payments, membership });

    const result = {
      dryRun,
      daysBeforeDue,
      beforeDue: 0,
      overdue: 0,
      enqueued: 0,
      skippedAlreadySent: 0,
      skippedNoEmail: 0,
    };
    if (kinds.length === 0) return result;

    const charges = await this.charges
      .createQueryBuilder("c")
      .leftJoinAndSelect("c.member", "m")
      .where("c.status IN (:...statuses)", {
        statuses: [ChargeStatus.PENDING, ChargeStatus.PARTIAL],
      })
      .andWhere("c.kind IN (:...kinds)", { kinds })
      // Only members still training / paying: no reminders after they leave or pause.
      .andWhere("m.status = :memberStatus", { memberStatus: MemberStatus.ACTIVE })
      .orderBy("c.dueDate", "ASC")
      .getMany();
    if (charges.length === 0) return result;

    const sent = await this.logs.find({
      where: {
        chargeId: In(charges.map((c) => c.id)),
        type: In([ReminderType.BEFORE_DUE, ReminderType.OVERDUE]),
        status: ReminderSendStatus.SENT,
      },
      select: ["chargeId", "type"],
    });
    const alreadySent = new Set(sent.map((l) => `${l.chargeId}:${l.type}`));

    const jobs: Array<{ name: string; data: ReminderJobData; jobId: string }> = [];
    for (const charge of charges) {
      const pastGrace = addDaysIsoDate(charge.dueDate, graceDays) < today;
      let type: ReminderType | null = null;
      if (!pastGrace && charge.dueDate >= today && charge.dueDate <= beforeDueTarget) {
        type = ReminderType.BEFORE_DUE;
      } else if (pastGrace && today >= addDaysIsoDate(charge.dueDate, graceDays + daysAfterOverdue)) {
        type = ReminderType.OVERDUE;
      }
      if (!type) continue;
      const email = charge.member?.email || charge.member?.guardianEmail;
      if (!email) {
        result.skippedNoEmail += 1;
        continue;
      }
      if (alreadySent.has(`${charge.id}:${type}`)) {
        result.skippedAlreadySent += 1;
        continue;
      }
      if (type === ReminderType.OVERDUE) result.overdue += 1;
      else result.beforeDue += 1;
      jobs.push({
        name: type === ReminderType.OVERDUE ? "overdue" : "before-due",
        data: { type, chargeId: charge.id },
        jobId: `${type}-${charge.id}`,
      });
    }

    if (!dryRun) {
      for (const job of jobs) {
        await addReplacingTerminalJob(this.queue, job.name, job.data, {
          ...REMINDER_JOB_OPTIONS,
          jobId: job.jobId,
        });
      }
      result.enqueued = jobs.length;
      await this.audit.record({
        actorUserId: actor.id ?? null,
        actorRole: actor.role ?? null,
        action: "REMINDERS_RUN",
        entityType: "Charge",
        metadata: { ...result },
      });
    }
    return result;
  }
}
