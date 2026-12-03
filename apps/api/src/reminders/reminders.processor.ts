import { Inject, Logger } from "@nestjs/common";
import { Processor, WorkerHost } from "@nestjs/bullmq";
import { InjectRepository } from "@nestjs/typeorm";
import { Job } from "bullmq";
import * as nodemailer from "nodemailer";
import { Repository } from "typeorm";
import {
  Charge,
  ChargeStatus,
  MemberStatus,
  Payment,
  ReminderLog,
  ReminderSendStatus,
  ReminderType,
} from "@vh/database";
import { remainingCents } from "../billing/billing.utils";
import { ModulesService } from "../modules/modules.service";
import { buildReminderEmail } from "./reminder-email";
import { EMAIL_REMINDERS_QUEUE, type ReminderJobData } from "./reminders.constants";

function smtpSecure(port: number): boolean {
  const raw = process.env.SMTP_SECURE?.trim().toLowerCase();
  if (raw === "true" || raw === "1") return true;
  if (raw === "false" || raw === "0") return false;
  return port === 465;
}

@Processor(EMAIL_REMINDERS_QUEUE)
export class EmailRemindersProcessor extends WorkerHost {
  private readonly logger = new Logger(EmailRemindersProcessor.name);

  constructor(
    @InjectRepository(Charge) private readonly charges: Repository<Charge>,
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(ReminderLog) private readonly logs: Repository<ReminderLog>,
    @Inject(ModulesService) private readonly modules: ModulesService,
  ) {
    super();
  }

  async process(job: Job<ReminderJobData>): Promise<void> {
    const { type, chargeId, paymentId } = job.data;
    if (!(await this.modules.isEnabled("email_reminders"))) return;
    if (!Object.values(ReminderType).includes(type)) return;
    if (type === ReminderType.RECEIPT && !paymentId) return;

    const charge = await this.charges.findOne({
      where: { id: chargeId },
      relations: { member: true, plan: true },
    });
    if (!charge?.member) return;

    const alreadySent = await this.logs.findOne({
      where:
        type === ReminderType.RECEIPT
          ? { chargeId, type, paymentId: paymentId ?? undefined, status: ReminderSendStatus.SENT }
          : { chargeId, type, status: ReminderSendStatus.SENT },
      select: ["id"],
    });
    if (alreadySent) return;

    let payment: Payment | null = null;
    if (type === ReminderType.RECEIPT) {
      if (!paymentId) return;
      payment = await this.payments.findOneBy({ id: paymentId });
      // Payment voided in the meantime: no receipt.
      if (!payment) return;
    } else {
      if (charge.status !== ChargeStatus.PENDING && charge.status !== ChargeStatus.PARTIAL) {
        // Paid or waived since the job was queued.
        return;
      }
      if (charge.member.status !== MemberStatus.ACTIVE) {
        // Left / paused since the job was queued: no payment reminders.
        // (Receipts above still go out — they confirm a payment that was actually made.)
        return;
      }
    }

    const recipient = charge.member.email || charge.member.guardianEmail;
    if (!recipient) return;

    const paidCents = await this.paidTotal(chargeId);
    const remaining = remainingCents(charge.amountCents, paidCents);
    const email = buildReminderEmail({
      type,
      kind: charge.kind,
      memberName: charge.member.fullName,
      planName: charge.plan?.name ?? "",
      period: charge.period,
      dueDate: charge.dueDate,
      amountCents: payment ? payment.amountCents : remaining,
      remainingCents: remaining,
    });

    const port = Number(process.env.SMTP_PORT ?? 587);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST ?? "127.0.0.1",
      port,
      secure: smtpSecure(port),
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    });

    // 1. Send. Only a failed SEND is retried by BullMQ (FAILED row + rethrow).
    try {
      await transporter.sendMail({
        from: process.env.SMTP_FROM ?? "noreply@vhteamfighters.local",
        to: recipient,
        subject: email.subject,
        text: email.text,
        html: email.html,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Reminder ${type} for charge ${chargeId} failed: ${message}`);
      await this.logs.save(
        this.logs.create({
          chargeId,
          paymentId: payment?.id ?? null,
          type,
          recipientEmail: recipient,
          status: ReminderSendStatus.FAILED,
          errorMessage: message.slice(0, 1000),
        }),
      );
      throw error;
    }

    // 2. The email is delivered: record it, but never fail the job from here. A
    //    rethrow would make BullMQ retry and send the same email again.
    try {
      await this.logs
        .createQueryBuilder()
        .insert()
        .into(ReminderLog)
        .values(
          this.logs.create({
            chargeId,
            paymentId: payment?.id ?? null,
            type,
            recipientEmail: recipient,
            status: ReminderSendStatus.SENT,
            errorMessage: null,
          }),
        )
        // A concurrent job already logged SENT (partial unique index): nothing to do.
        .orIgnore()
        .execute();
    } catch (error) {
      this.logger.error(
        `Reminder ${type} for charge ${chargeId} was SENT to the recipient but its ` +
          `ReminderLog row could not be saved (not retrying, to avoid a duplicate email): ` +
          `${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async paidTotal(chargeId: string): Promise<number> {
    const raw = await this.payments
      .createQueryBuilder("p")
      .select("COALESCE(SUM(p.amountCents), 0)", "sum")
      .where("p.chargeId = :chargeId", { chargeId })
      .getRawOne<{ sum: string }>();
    return Number(raw?.sum ?? 0);
  }
}
