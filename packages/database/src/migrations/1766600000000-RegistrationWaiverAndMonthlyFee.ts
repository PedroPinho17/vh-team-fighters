import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Athletes without training plans:
 * - Charge."waiverReason" says why a charge is WAIVED: LEGACY (athlete from before the app,
 *   registration never charged) or OTHER (exempt). The existing free-text "waivedReason"
 *   stays as the note. Existing WAIVED rows become OTHER, so every WAIVED charge has a reason
 *   and nothing else may carry one (CHECK).
 * - Member."monthlyFeeCents" is a per-athlete monthly amount, used when the modality
 *   combination has no defined price (null = price from the modalities).
 *
 * Member."trainingPlanId" and BillingSettings."chargeRegistrationOnReactivate" are no longer
 * read by billing but keep their data here; a later migration drops them.
 */
export class RegistrationWaiverAndMonthlyFee1766600000000 implements MigrationInterface {
  name = "RegistrationWaiverAndMonthlyFee1766600000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE "ChargeWaiverReason" AS ENUM ('LEGACY', 'OTHER')`);
    await queryRunner.query(
      `ALTER TABLE "Charge" ADD COLUMN IF NOT EXISTS "waiverReason" "ChargeWaiverReason"`,
    );
    await queryRunner.query(
      `UPDATE "Charge" SET "waiverReason" = 'OTHER' WHERE "status" = 'WAIVED' AND "waiverReason" IS NULL`,
    );
    await queryRunner.query(`
      ALTER TABLE "Charge"
      ADD CONSTRAINT "Charge_waiverReason_check"
      CHECK ("waiverReason" IS NULL OR "status" = 'WAIVED')
    `);

    await queryRunner.query(
      `ALTER TABLE "Member" ADD COLUMN IF NOT EXISTS "monthlyFeeCents" INTEGER`,
    );
    await queryRunner.query(`
      ALTER TABLE "Member"
      ADD CONSTRAINT "Member_monthlyFeeCents_check"
      CHECK ("monthlyFeeCents" IS NULL OR "monthlyFeeCents" >= 0)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "Member" DROP CONSTRAINT IF EXISTS "Member_monthlyFeeCents_check"`,
    );
    await queryRunner.query(`ALTER TABLE "Member" DROP COLUMN IF EXISTS "monthlyFeeCents"`);
    await queryRunner.query(
      `ALTER TABLE "Charge" DROP CONSTRAINT IF EXISTS "Charge_waiverReason_check"`,
    );
    await queryRunner.query(`ALTER TABLE "Charge" DROP COLUMN IF EXISTS "waiverReason"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "ChargeWaiverReason"`);
  }
}
