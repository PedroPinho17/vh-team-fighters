import { Inject, Logger } from "@nestjs/common";
import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Job } from "bullmq";
import { ModulesService } from "../modules/modules.service";
import { AuditService } from "./audit.service";
import { BillingAutomationService } from "./billing-automation.service";
import { lisbonDate } from "./billing.utils";
import {
  BILLING_MONTHLY_JOB,
  BILLING_MONTHLY_QUEUE,
} from "./billing-monthly.constants";

@Processor(BILLING_MONTHLY_QUEUE)
export class BillingMonthlyProcessor extends WorkerHost {
  private readonly logger = new Logger(BillingMonthlyProcessor.name);

  constructor(
    @Inject(BillingAutomationService) private readonly automation: BillingAutomationService,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {
    super();
  }

  /**
   * Daily at 06:00 Lisbon. From the configured day to the end of the month it generates the
   * month until one run finishes without failures: if the API was asleep on the exact day
   * (Render free tier), the next morning catches up. Generation is insert-or-ignore per
   * athlete and period (unique key), so a catch-up never duplicates a charge.
   */
  async process(job: Job): Promise<void> {
    if (job.name !== BILLING_MONTHLY_JOB) return;
    if (!(await this.modules.isEnabled("payments"))) {
      this.logger.debug("Skipping billing-monthly: payments module disabled");
      return;
    }
    const settings = await this.automation.getSettings();
    const { day, yearMonth } = lisbonDate();
    if (day < settings.monthlyGenerateDay) {
      this.logger.debug(
        `Skipping billing-monthly: Lisbon day ${day} < generate day ${settings.monthlyGenerateDay}`,
      );
      return;
    }
    if (await this.audit.monthlyGenerationDone(yearMonth)) {
      this.logger.debug(`Skipping billing-monthly: ${yearMonth} already generated`);
      return;
    }
    await this.automation.ensureAllMonthlyCharges(undefined, {});
  }
}