import { Inject, Injectable, Logger, OnModuleInit, Optional } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import { BillingAutomationService } from "../billing/billing-automation.service";
import {
  EMAIL_REMINDERS_QUEUE,
  REMINDERS_DAILY_JOB,
  REMINDERS_DEFAULT_SEND_TIME,
  REMINDERS_SCHEDULER_ID,
  REMINDERS_TZ,
} from "./reminders.constants";

const SEND_TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** «09:30» → «30 9 * * *». Anything that is not HH:MM (24 h) falls back to 09:00. */
export function sendTimeToCron(sendTime: string | null | undefined): string {
  const match = SEND_TIME_RE.exec(sendTime?.trim() ?? "") ?? SEND_TIME_RE.exec(REMINDERS_DEFAULT_SEND_TIME)!;
  return `${Number(match[2])} ${Number(match[1])} * * *`;
}

/** The send time as stored, or 09:00 when it is not valid HH:MM. */
export function normaliseSendTime(sendTime: string | null | undefined): string {
  const value = sendTime?.trim() ?? "";
  return SEND_TIME_RE.test(value) ? value : REMINDERS_DEFAULT_SEND_TIME;
}

type QueueWithScheduler = Queue & {
  upsertJobScheduler?: (
    id: string,
    repeat: { pattern: string; tz?: string },
    template: { name: string; data?: object },
  ) => Promise<void>;
};

/**
 * Registers the daily Lisbon run of the payment reminders, so they go out without anyone
 * pressing «Enviar lembretes». The hour is «Hora de envio automático» in BillingSettings
 * (09:00 by default); saving a new one calls syncSchedule, so no restart is needed. Same
 * pattern as BillingMonthlyScheduler.
 */
@Injectable()
export class RemindersScheduler implements OnModuleInit {
  private readonly logger = new Logger(RemindersScheduler.name);

  constructor(
    @InjectQueue(EMAIL_REMINDERS_QUEUE) private readonly queue: Queue,
    @Optional() @Inject(BillingAutomationService) private readonly billing?: BillingAutomationService,
  ) {}

  async onModuleInit(): Promise<void> {
    let sendTime = REMINDERS_DEFAULT_SEND_TIME;
    try {
      const settings = await this.billing?.getSettings();
      sendTime = normaliseSendTime(settings?.reminderSendTime);
    } catch (error) {
      this.logger.warn(
        `Could not read the reminders send time, using ${REMINDERS_DEFAULT_SEND_TIME}: ${error instanceof Error ? error.message : error}`,
      );
    }
    await this.syncSchedule(sendTime);
  }

  /** Creates or moves the daily job to `sendTime` (HH:MM, Lisbon). Never throws. */
  async syncSchedule(sendTime?: string | null): Promise<void> {
    const repeat = { pattern: sendTimeToCron(sendTime), tz: REMINDERS_TZ };
    try {
      const queue = this.queue as QueueWithScheduler;
      if (typeof queue.upsertJobScheduler === "function") {
        await queue.upsertJobScheduler(REMINDERS_SCHEDULER_ID, repeat, {
          name: REMINDERS_DAILY_JOB,
          data: {},
        });
      } else {
        await this.queue.add(
          REMINDERS_DAILY_JOB,
          {},
          { jobId: REMINDERS_SCHEDULER_ID, repeat, removeOnComplete: true, removeOnFail: 100 },
        );
      }
      this.logger.log(`Reminders job scheduler registered (${repeat.pattern}, ${REMINDERS_TZ})`);
    } catch (error) {
      this.logger.warn(
        `Could not register reminders scheduler: ${error instanceof Error ? error.message : error}`,
      );
    }
  }
}
