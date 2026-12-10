import { Inject, Logger } from "@nestjs/common";
import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Job } from "bullmq";
import { ModulesService } from "../modules/modules.service";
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
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== BILLING_MONTHLY_JOB) return;
    if (!(await this.modules.isEnabled("payments"))) {
      this.logger.debug("Skipping billing-monthly: payments module disabled");
      return;
    }
    const settings = await this.automation.getSettings();
    const { day } = lisbonDate();
    if (day !== settings.monthlyGenerateDay) {
      this.logger.debug(
        `Skipping billing-monthly: Lisbon day ${day} ≠ generate day ${settings.monthlyGenerateDay}`,
      );
      return;
    }
    await this.automation.ensureAllMonthlyCharges(undefined, {});
  }
}