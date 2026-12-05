import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import {
  BILLING_MONTHLY_JOB,
  BILLING_MONTHLY_QUEUE,
  BILLING_MONTHLY_SCHEDULER_ID,
} from "./billing-monthly.constants";

/** Registers the daily Lisbon 06:00 cron for athlete monthly charge generation. */
@Injectable()
export class BillingMonthlyScheduler implements OnModuleInit {
  private readonly logger = new Logger(BillingMonthlyScheduler.name);

  constructor(
    @InjectQueue(BILLING_MONTHLY_QUEUE) private readonly queue: Queue,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      const queueAny = this.queue as Queue & {
        upsertJobScheduler?: (
          id: string,
          repeat: { pattern: string; tz?: string },
          template: { name: string; data?: object },
        ) => Promise<void>;
      };
      if (typeof queueAny.upsertJobScheduler === "function") {
        await queueAny.upsertJobScheduler(
          BILLING_MONTHLY_SCHEDULER_ID,
          { pattern: "0 6 * * *", tz: "Europe/Lisbon" },
          { name: BILLING_MONTHLY_JOB, data: {} },
        );
      } else {
        await this.queue.add(
          BILLING_MONTHLY_JOB,
          {},
          {
            jobId: BILLING_MONTHLY_SCHEDULER_ID,
            repeat: { pattern: "0 6 * * *", tz: "Europe/Lisbon" },
            removeOnComplete: true,
            removeOnFail: 100,
          },
        );
      }
      this.logger.log("Billing monthly job scheduler registered (0 6 * * *, Europe/Lisbon)");
    } catch (error) {
      this.logger.warn(
        `Could not register billing monthly scheduler: ${error instanceof Error ? error.message : error}`,
      );
    }
  }
}