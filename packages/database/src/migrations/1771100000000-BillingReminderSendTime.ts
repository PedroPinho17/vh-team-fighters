import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Daily send time of the automatic payment emails («Hora de envio automático»), HH:MM in
 * Europe/Lisbon. Additive: existing rows get 09:00, the time the job always used.
 */
export class BillingReminderSendTime1771100000000 implements MigrationInterface {
  name = "BillingReminderSendTime1771100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "BillingSettings" ADD COLUMN IF NOT EXISTS "reminderSendTime" varchar(5) NOT NULL DEFAULT '09:00'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "BillingSettings" DROP COLUMN IF EXISTS "reminderSendTime"`);
  }
}
