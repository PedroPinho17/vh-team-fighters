import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Optional «payment_receipts» module — non-fiscal PDF payment receipts.
 * On by default so confirmation emails and admin downloads work out of the box.
 */
export class PaymentReceiptsModuleFlag1768400000000 implements MigrationInterface {
  name = "PaymentReceiptsModuleFlag1768400000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "ModuleFlag" ("key", "enabled", "updatedAt")
      VALUES ('payment_receipts', true, CURRENT_TIMESTAMP)
      ON CONFLICT ("key") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "ModuleFlag" WHERE "key" = 'payment_receipts'`);
  }
}
