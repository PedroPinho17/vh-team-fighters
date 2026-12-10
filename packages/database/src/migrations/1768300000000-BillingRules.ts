import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Configurable billing calendar on BillingSettings:
 * due day, generate day, grace, reminder offsets, and optional email payment instructions.
 */
export class BillingRules1768300000000 implements MigrationInterface {
  name = "BillingRules1768300000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "BillingSettings"
        ADD COLUMN IF NOT EXISTS "monthlyDueDay" SMALLINT NOT NULL DEFAULT 8,
        ADD COLUMN IF NOT EXISTS "monthlyGenerateDay" SMALLINT NOT NULL DEFAULT 1,
        ADD COLUMN IF NOT EXISTS "graceDaysBeforeOverdue" SMALLINT NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "daysBeforeDueReminder" SMALLINT NOT NULL DEFAULT 3,
        ADD COLUMN IF NOT EXISTS "daysAfterOverdueReminder" SMALLINT NOT NULL DEFAULT 1,
        ADD COLUMN IF NOT EXISTS "paymentInstructions" TEXT
    `);
    await queryRunner.query(`
      ALTER TABLE "BillingSettings"
        DROP CONSTRAINT IF EXISTS "BillingSettings_monthlyDueDay_check",
        DROP CONSTRAINT IF EXISTS "BillingSettings_monthlyGenerateDay_check",
        DROP CONSTRAINT IF EXISTS "BillingSettings_graceDaysBeforeOverdue_check",
        DROP CONSTRAINT IF EXISTS "BillingSettings_daysBeforeDueReminder_check",
        DROP CONSTRAINT IF EXISTS "BillingSettings_daysAfterOverdueReminder_check"
    `);
    await queryRunner.query(`
      ALTER TABLE "BillingSettings"
        ADD CONSTRAINT "BillingSettings_monthlyDueDay_check"
          CHECK ("monthlyDueDay" >= 1 AND "monthlyDueDay" <= 28),
        ADD CONSTRAINT "BillingSettings_monthlyGenerateDay_check"
          CHECK ("monthlyGenerateDay" >= 1 AND "monthlyGenerateDay" <= 28),
        ADD CONSTRAINT "BillingSettings_graceDaysBeforeOverdue_check"
          CHECK ("graceDaysBeforeOverdue" >= 0 AND "graceDaysBeforeOverdue" <= 15),
        ADD CONSTRAINT "BillingSettings_daysBeforeDueReminder_check"
          CHECK ("daysBeforeDueReminder" >= 0 AND "daysBeforeDueReminder" <= 15),
        ADD CONSTRAINT "BillingSettings_daysAfterOverdueReminder_check"
          CHECK ("daysAfterOverdueReminder" >= 0 AND "daysAfterOverdueReminder" <= 30)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "BillingSettings"
        DROP CONSTRAINT IF EXISTS "BillingSettings_monthlyDueDay_check",
        DROP CONSTRAINT IF EXISTS "BillingSettings_monthlyGenerateDay_check",
        DROP CONSTRAINT IF EXISTS "BillingSettings_graceDaysBeforeOverdue_check",
        DROP CONSTRAINT IF EXISTS "BillingSettings_daysBeforeDueReminder_check",
        DROP CONSTRAINT IF EXISTS "BillingSettings_daysAfterOverdueReminder_check"
    `);
    await queryRunner.query(`
      ALTER TABLE "BillingSettings"
        DROP COLUMN IF EXISTS "paymentInstructions",
        DROP COLUMN IF EXISTS "daysAfterOverdueReminder",
        DROP COLUMN IF EXISTS "daysBeforeDueReminder",
        DROP COLUMN IF EXISTS "graceDaysBeforeOverdue",
        DROP COLUMN IF EXISTS "monthlyGenerateDay",
        DROP COLUMN IF EXISTS "monthlyDueDay"
    `);
  }
}
