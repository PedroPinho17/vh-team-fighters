import type { Logger } from "@nestjs/common";
import type { Queue } from "bullmq";
import { ReminderType } from "@vh/database";
import type { ModulesService } from "../modules/modules.service";
import {
  REMINDER_JOB_OPTIONS,
  type ReminderJobData,
} from "../reminders/reminders.constants";

/**
 * Queue a receipt email. Call it only AFTER the payment transaction has committed: a
 * failed enqueue is logged and swallowed, never propagated to the request.
 * The job id is per payment, so repeated calls are idempotent (and the worker skips a
 * receipt that was already SENT).
 */
export async function enqueueReceiptJob(
  deps: { queue?: Queue; modules: ModulesService; logger: Logger },
  chargeId: string,
  paymentId: string,
): Promise<void> {
  const { queue, modules, logger } = deps;
  if (!queue) return;
  try {
    if (!(await modules.isEnabled("email_reminders"))) return;
    const data: ReminderJobData = { type: ReminderType.RECEIPT, chargeId, paymentId };
    await queue.add("receipt", data, {
      ...REMINDER_JOB_OPTIONS,
      jobId: `${ReminderType.RECEIPT}-${paymentId}`,
    });
  } catch (error) {
    // The payment is already committed; a failed enqueue must not fail the request.
    logger.warn(`Could not enqueue receipt for payment ${paymentId}: ${String(error)}`);
  }
}

/**
 * One grouped receipt for a lump-sum payment that touched several charges.
 * Job id is derived from sorted payment ids so retries stay idempotent.
 */
export async function enqueueGroupedReceiptJob(
  deps: { queue?: Queue; modules: ModulesService; logger: Logger },
  allocations: Array<{ chargeId: string; paymentId: string }>,
): Promise<void> {
  const { queue, modules, logger } = deps;
  if (!queue || allocations.length === 0) return;
  try {
    if (!(await modules.isEnabled("email_reminders"))) return;
    if (allocations.length === 1) {
      const only = allocations[0]!;
      await enqueueReceiptJob(deps, only.chargeId, only.paymentId);
      return;
    }
    const paymentIds = allocations.map((a) => a.paymentId).sort();
    const first = allocations[0]!;
    const data: ReminderJobData = {
      type: ReminderType.RECEIPT,
      chargeId: first.chargeId,
      paymentId: first.paymentId,
      paymentIds,
      grouped: true,
    };
    await queue.add("receipt-grouped", data, {
      ...REMINDER_JOB_OPTIONS,
      jobId: `${ReminderType.RECEIPT}-group-${paymentIds.join("-").slice(0, 180)}`,
    });
  } catch (error) {
    logger.warn(`Could not enqueue grouped receipt: ${String(error)}`);
  }
}
