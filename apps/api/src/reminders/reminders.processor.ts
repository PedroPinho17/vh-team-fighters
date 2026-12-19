import { Inject, Logger, Optional } from "@nestjs/common";
import { Processor, WorkerHost } from "@nestjs/bullmq";
import { InjectRepository } from "@nestjs/typeorm";
import { Job } from "bullmq";
import { In, Repository } from "typeorm";
import {
  Charge,
  ChargeKind,
  ChargeStatus,
  MemberStatus,
  NotificationRecipient,
  Payment,
  ReminderLog,
  ReminderSendStatus,
  ReminderType,
} from "@vh/database";
import { BillingAutomationService } from "../billing/billing-automation.service";
import { remainingCents } from "../billing/billing.utils";
import { ModulesService } from "../modules/modules.service";
import {
  PaymentReceiptService,
  receiptMailAttachment,
} from "../payments/payment-receipt.service";
import { renderAppEmail } from "../emails/email-registry";
import { reminderEmailTemplate } from "./reminder-email";
import { createMailTransport, mailFrom, mailRecipient } from "./mail";
import {
  EMAIL_REMINDERS_QUEUE,
  EMAIL_TEST_JOB,
  NOTIFICATION_EMAIL_JOB,
  REMINDERS_DAILY_JOB,
  type EmailTestJobData,
  type NotificationEmailJobData,
  type ReminderJobData,
} from "./reminders.constants";
import { sendNotificationEmail } from "./notification-email";
import { RemindersService } from "./reminders.service";

@Processor(EMAIL_REMINDERS_QUEUE)
export class EmailRemindersProcessor extends WorkerHost {
  private readonly logger = new Logger(EmailRemindersProcessor.name);

  constructor(
    @InjectRepository(Charge) private readonly charges: Repository<Charge>,
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(ReminderLog) private readonly logs: Repository<ReminderLog>,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(BillingAutomationService) private readonly billing: BillingAutomationService,
    @Optional() @Inject(PaymentReceiptService) private readonly receipts?: PaymentReceiptService,
    @InjectRepository(NotificationRecipient)
    private readonly notificationRecipients?: Repository<NotificationRecipient>,
    @Optional() @Inject(RemindersService) private readonly reminders?: RemindersService,
  ) {
    super();
  }

  async process(job: Job<ReminderJobData | NotificationEmailJobData | EmailTestJobData>): Promise<void> {
    // Daily 09:00 Lisbon: queue the reminders that are due today. run() reads the days from the
    // billing settings and the payments / membership modules; each (charge, type) is sent at
    // most once (SENT ReminderLog row + jobId `${type}-${chargeId}`), so a repeated run is harmless.
    if (job.name === REMINDERS_DAILY_JOB) {
      if (!this.reminders) return;
      if (!(await this.modules.isEnabled("email_reminders"))) {
        this.logger.debug("Skipping daily reminders: email_reminders module disabled");
        return;
      }
      const result = await this.reminders.run({}, {});
      this.logger.log(
        `Daily reminders: ${result.enqueued} queued (before due ${result.beforeDue}, overdue ${result.overdue})`,
      );
      return;
    }
    // «Enviar teste para mim» (Emails): rendered when queued, to the admin who asked.
    if (job.name === EMAIL_TEST_JOB) {
      const { to, name, subject, html, text } = job.data as EmailTestJobData;
      const transport = await createMailTransport();
      await transport.sendMail({
        from: await mailFrom(),
        to: mailRecipient(to, name),
        subject,
        html,
        text,
      });
      return;
    }
    // «Enviar notificação» shares this queue (same SMTP, same retry rules).
    if (job.name === NOTIFICATION_EMAIL_JOB) {
      if (!this.notificationRecipients) return;
      await sendNotificationEmail(
        (job.data as NotificationEmailJobData).recipientId,
        this.notificationRecipients,
        this.modules,
        this.logger,
      );
      return;
    }
    const { type, chargeId, paymentId, paymentIds, grouped } = job.data as ReminderJobData;
    if (!(await this.modules.isEnabled("email_reminders"))) return;
    if (!Object.values(ReminderType).includes(type)) return;
    if (type === ReminderType.RECEIPT && !paymentId && !(paymentIds && paymentIds.length)) return;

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
    let groupedLines: Array<{ label: string; amountCents: number }> | undefined;
    let receiptAmountCents = 0;
    let remainingAfter = 0;

    if (type === ReminderType.RECEIPT && grouped && paymentIds && paymentIds.length > 1) {
      const payments = await this.payments.find({
        where: { id: In(paymentIds) },
        relations: { charge: { plan: true } },
      });
      if (payments.length === 0) return;
      groupedLines = payments.map((p) => {
        const kind = p.charge?.kind;
        const label =
          kind === ChargeKind.REGISTRATION
            ? `Inscrição (${p.charge?.period ?? ""})`
            : kind === ChargeKind.MEMBERSHIP
              ? `Quota (${p.charge?.period ?? ""})`
              : `Mensalidade (${p.charge?.period ?? ""})`;
        return { label, amountCents: p.amountCents };
      });
      receiptAmountCents = payments.reduce((s, p) => s + p.amountCents, 0);
      const memberId = charge.memberId;
      const open = await this.charges.find({
        where: {
          memberId,
          status: In([ChargeStatus.PENDING, ChargeStatus.PARTIAL]),
        },
      });
      for (const c of open) {
        const paid = await this.paidTotal(c.id);
        remainingAfter += remainingCents(c.amountCents, paid);
      }
      payment = payments[0] ?? null;
    } else if (type === ReminderType.RECEIPT) {
      if (!paymentId) return;
      payment = await this.payments.findOneBy({ id: paymentId });
      // Payment voided in the meantime: no receipt.
      if (!payment) return;
      receiptAmountCents = payment.amountCents;
      const paidCents = await this.paidTotal(chargeId);
      remainingAfter = remainingCents(charge.amountCents, paidCents);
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
      const paidCents = await this.paidTotal(chargeId);
      remainingAfter = remainingCents(charge.amountCents, paidCents);
      receiptAmountCents = remainingAfter;
    }

    const recipient = charge.member.email || charge.member.guardianEmail;
    if (!recipient) return;

    const billingSettings = await this.billing.getSettings();
    const template = reminderEmailTemplate({
      type,
      kind: charge.kind,
      memberName: charge.member.fullName,
      planName: charge.plan?.name ?? "",
      period: charge.period,
      dueDate: charge.dueDate,
      amountCents: receiptAmountCents,
      remainingCents: remainingAfter,
      groupedLines,
      paymentInstructions: billingSettings.paymentInstructions,
    });
    // Edited in «Emails»; null = this optional email was switched off there.
    const email = await renderAppEmail(template.key, template.vars);
    if (!email) return;

    const transporter = await createMailTransport();

    let attachments: Array<ReturnType<typeof receiptMailAttachment>> | undefined;
    if (type === ReminderType.RECEIPT && this.receipts) {
      const pdf = await this.receipts.tryBuildAttachment({
        paymentId,
        paymentIds,
        grouped: Boolean(grouped),
      });
      if (pdf) attachments = [receiptMailAttachment(pdf)];
    }

    // 1. Send. Only a failed SEND is retried by BullMQ (FAILED row + rethrow).
    try {
      await transporter.sendMail({
        from: await mailFrom(),
        to: mailRecipient(recipient, charge.member.fullName),
        subject: email.subject,
        text: email.text,
        html: email.html,
        attachments,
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
