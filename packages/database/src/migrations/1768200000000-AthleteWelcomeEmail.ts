import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * «Boas-vindas ao clube» — new editable email. ADD VALUE must not run inside a transaction.
 */
export class AthleteWelcomeEmail1768200000000 implements MigrationInterface {
  name = "AthleteWelcomeEmail1768200000000";

  transaction = false as const;

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "EmailTemplateKey" ADD VALUE IF NOT EXISTS 'athlete_welcome'`,
    );
    await queryRunner.query(
      `ALTER TABLE "EmailTemplate" DROP CONSTRAINT IF EXISTS "EmailTemplate_enabled_optional_check"`,
    );
    await queryRunner.query(`
      ALTER TABLE "EmailTemplate" ADD CONSTRAINT "EmailTemplate_enabled_optional_check"
      CHECK ("enabled" OR "key" IN (
        'payment_receipt',
        'payment_receipt_grouped',
        'payment_before_due',
        'payment_overdue',
        'athlete_welcome'
      ))
    `);
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Postgres cannot remove enum values safely; optional CHECK stays widened.
  }
}