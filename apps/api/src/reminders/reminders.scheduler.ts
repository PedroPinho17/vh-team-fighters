import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import {
  EMAIL_REMINDERS_QUEUE,
  REMINDERS_CRON,
  REMINDERS_DAILY_JOB,
  REMINDERS_SCHEDULER_ID,
  REMINDERS_TZ,
} from "./reminders.constants";

/**
 * Registers the daily Lisbon 09:00 run of the payment reminders, so they go out without anyone
 * pressing «Enviar lembretes». Same pattern as BillingMonthlyScheduler.
 */
@Injectable()
export class RemindersScheduler implements OnModuleInit {
  private readonly logger = new Logger(RemindersScheduler.name);

  constructor(@InjectQueue(EMAIL_REMINDERS_QUEUE) private readonly queue: Queue) {}

  async onModuleInit(): Promise<void> {
    const repeat = { pattern: REMINDERS_CRON, tz: REMINDERS_TZ };
    try {
      const queueAny = this.queue as Queue & {
        upsertJobScheduler?: (
          id: string,
          repeat: { pattern: string; tz?: string },
          template: { name: string; data?: object },
        ) => Promise<void>;
      };
      if (typeof queueAny.upsertJobScheduler === "function") {
        await queueAny.upsertJobScheduler(REMINDERS_SCHEDULER_ID, repeat, {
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
      this.logger.log(`Reminders job scheduler registered (${REMINDERS_CRON}, ${REMINDERS_TZ})`);
    } catch (error) {
      this.logger.warn(
        `Could not register reminders scheduler: ${error instanceof Error ? error.message : error}`,
      );
    }
  }
}
