import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Smart billing: PriceGroup + modality mapping, ChargeKind (REGISTRATION|MONTHLY|MEMBERSHIP),
 * suggested/override fields, BillingSettings singleton.
 *
 * Payment.memberId remains a known denormalization of Charge.memberId (FK-checked on write);
 * removing it would break existing payment queries and is intentionally out of scope.
 */
export class SmartBilling1766400000000 implements MigrationInterface {
  name = "SmartBilling1766400000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "PriceGroup" (
        "id" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "monthlyPriceCents" INTEGER NOT NULL,
        "addOnPriceCents" INTEGER,
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "active" BOOLEAN NOT NULL DEFAULT true,
        "amountPendingConfirmation" BOOLEAN NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "PriceGroup_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "PriceGroup_monthlyPriceCents_check" CHECK ("monthlyPriceCents" >= 0),
        CONSTRAINT "PriceGroup_addOnPriceCents_check" CHECK ("addOnPriceCents" IS NULL OR "addOnPriceCents" >= 0)
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "PriceGroup_name_key" ON "PriceGroup"("name")`,
    );

    await queryRunner.query(`
      CREATE TABLE "BillingSettings" (
        "id" TEXT NOT NULL DEFAULT 'default',
        "registrationFeeCents" INTEGER NOT NULL DEFAULT 2500,
        "chargeRegistrationOnReactivate" BOOLEAN NOT NULL DEFAULT false,
        "prorateFirstMonth" BOOLEAN NOT NULL DEFAULT false,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "BillingSettings_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "BillingSettings_registrationFeeCents_check" CHECK ("registrationFeeCents" >= 0)
      )
    `);
    await queryRunner.query(`
      INSERT INTO "BillingSettings" ("id", "registrationFeeCents", "chargeRegistrationOnReactivate", "prorateFirstMonth")
      VALUES ('default', 2500, false, false)
      ON CONFLICT ("id") DO NOTHING
    `);

    // Club seed prices — never invent others.
    await queryRunner.query(`
      INSERT INTO "PriceGroup" ("id", "name", "monthlyPriceCents", "addOnPriceCents", "sortOrder", "active", "amountPendingConfirmation")
      VALUES
        ('pg_striking', 'Striking', 3500, NULL, 1, true, false),
        ('pg_jiujitsu', 'Jiu Jitsu', 1500, 1500, 2, true, true)
      ON CONFLICT ("id") DO NOTHING
    `);

    await queryRunner.query(
      `ALTER TABLE "Modality" ADD COLUMN IF NOT EXISTS "priceGroupId" TEXT`,
    );
    await queryRunner.query(`
      ALTER TABLE "Modality"
      ADD CONSTRAINT "Modality_priceGroupId_fkey"
      FOREIGN KEY ("priceGroupId") REFERENCES "PriceGroup"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION
    `);
    await queryRunner.query(
      `CREATE INDEX "Modality_priceGroupId_idx" ON "Modality"("priceGroupId")`,
    );

    // Map known modalities (slug) to groups when present.
    await queryRunner.query(`
      UPDATE "Modality" SET "priceGroupId" = 'pg_striking'
      WHERE LOWER("slug") IN ('boxe', 'kickboxing', 'muay-thai', 'muaythai')
        AND "priceGroupId" IS NULL
    `);
    await queryRunner.query(`
      UPDATE "Modality" SET "priceGroupId" = 'pg_jiujitsu'
      WHERE LOWER("slug") IN ('jiu-jitsu', 'jiujitsu', 'bjj')
        AND "priceGroupId" IS NULL
    `);

    await queryRunner.query(
      `CREATE TYPE "ChargeKind" AS ENUM ('REGISTRATION', 'MONTHLY', 'MEMBERSHIP')`,
    );

    await queryRunner.query(
      `ALTER TABLE "Charge" ADD COLUMN IF NOT EXISTS "kind_new" "ChargeKind"`,
    );
    await queryRunner.query(`
      UPDATE "Charge" SET "kind_new" = CASE
        WHEN "kind"::text = 'TRAINING' THEN 'MONTHLY'::"ChargeKind"
        WHEN "kind"::text = 'MEMBERSHIP' THEN 'MEMBERSHIP'::"ChargeKind"
        ELSE 'MONTHLY'::"ChargeKind"
      END
    `);
    await queryRunner.query(`ALTER TABLE "Charge" DROP COLUMN "kind"`);
    await queryRunner.query(
      `ALTER TABLE "Charge" RENAME COLUMN "kind_new" TO "kind"`,
    );
    await queryRunner.query(
      `ALTER TABLE "Charge" ALTER COLUMN "kind" SET NOT NULL`,
    );

    await queryRunner.query(
      `ALTER TABLE "Charge" ALTER COLUMN "planId" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "Charge" ALTER COLUMN "period" TYPE VARCHAR(16)`,
    );

    await queryRunner.query(
      `ALTER TABLE "Charge" ADD COLUMN IF NOT EXISTS "suggestedAmountCents" INTEGER`,
    );
    await queryRunner.query(
      `UPDATE "Charge" SET "suggestedAmountCents" = "amountCents" WHERE "suggestedAmountCents" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "Charge" ALTER COLUMN "suggestedAmountCents" SET NOT NULL`,
    );
    await queryRunner.query(`
      ALTER TABLE "Charge"
      ADD CONSTRAINT "Charge_suggestedAmountCents_check"
      CHECK ("suggestedAmountCents" >= 0)
    `);

    await queryRunner.query(
      `ALTER TABLE "Charge" ADD COLUMN IF NOT EXISTS "amountOverridden" BOOLEAN NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "Charge" ADD COLUMN IF NOT EXISTS "overrideReason" TEXT`,
    );
    await queryRunner.query(
      `ALTER TABLE "Charge" ADD COLUMN IF NOT EXISTS "overriddenByUserId" TEXT`,
    );
    await queryRunner.query(`
      ALTER TABLE "Charge"
      ADD CONSTRAINT "Charge_overriddenByUserId_fkey"
      FOREIGN KEY ("overriddenByUserId") REFERENCES "user"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION
    `);

    await queryRunner.query(
      `ALTER TABLE "Charge" DROP CONSTRAINT IF EXISTS "Charge_memberId_planId_period_key"`,
    );
    // Deduplicate before unique (memberId, kind, period) if legacy duplicates exist.
    await queryRunner.query(`
      DELETE FROM "Charge" c
      USING "Charge" d
      WHERE c."memberId" = d."memberId"
        AND c."kind" = d."kind"
        AND c."period" = d."period"
        AND c."id" > d."id"
    `);
    await queryRunner.query(`
      ALTER TABLE "Charge"
      ADD CONSTRAINT "Charge_memberId_kind_period_key"
      UNIQUE ("memberId", "kind", "period")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "Charge" DROP CONSTRAINT IF EXISTS "Charge_memberId_kind_period_key"`,
    );

    // MONTHLY charges without a plan cannot round-trip to PlanKind; assign a fallback plan if needed.
    await queryRunner.query(`
      UPDATE "Charge" c
      SET "planId" = (
        SELECT p."id" FROM "Plan" p
        WHERE p."kind"::text = 'TRAINING' AND p."active" = true
        ORDER BY p."sortOrder" ASC
        LIMIT 1
      )
      WHERE c."planId" IS NULL AND c."kind"::text = 'MONTHLY'
    `);
    await queryRunner.query(`
      UPDATE "Charge" c
      SET "planId" = (
        SELECT p."id" FROM "Plan" p
        WHERE p."kind"::text = 'MEMBERSHIP' AND p."active" = true
        ORDER BY p."sortOrder" ASC
        LIMIT 1
      )
      WHERE c."planId" IS NULL AND c."kind"::text = 'MEMBERSHIP'
    `);
    // Drop registration charges — no PlanKind equivalent.
    await queryRunner.query(
      `DELETE FROM "Charge" WHERE "kind"::text = 'REGISTRATION'`,
    );

    await queryRunner.query(
      `ALTER TABLE "Charge" DROP CONSTRAINT IF EXISTS "Charge_overriddenByUserId_fkey"`,
    );
    await queryRunner.query(
      `ALTER TABLE "Charge" DROP COLUMN IF EXISTS "overriddenByUserId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "Charge" DROP COLUMN IF EXISTS "overrideReason"`,
    );
    await queryRunner.query(
      `ALTER TABLE "Charge" DROP COLUMN IF EXISTS "amountOverridden"`,
    );
    await queryRunner.query(
      `ALTER TABLE "Charge" DROP CONSTRAINT IF EXISTS "Charge_suggestedAmountCents_check"`,
    );
    await queryRunner.query(
      `ALTER TABLE "Charge" DROP COLUMN IF EXISTS "suggestedAmountCents"`,
    );

    await queryRunner.query(
      `ALTER TABLE "Charge" ADD COLUMN IF NOT EXISTS "kind_old" "PlanKind"`,
    );
    await queryRunner.query(`
      UPDATE "Charge" SET "kind_old" = CASE
        WHEN "kind"::text = 'MEMBERSHIP' THEN 'MEMBERSHIP'::"PlanKind"
        ELSE 'TRAINING'::"PlanKind"
      END
    `);
    await queryRunner.query(`ALTER TABLE "Charge" DROP COLUMN "kind"`);
    await queryRunner.query(
      `ALTER TABLE "Charge" RENAME COLUMN "kind_old" TO "kind"`,
    );
    await queryRunner.query(
      `ALTER TABLE "Charge" ALTER COLUMN "kind" SET NOT NULL`,
    );
    await queryRunner.query(`DROP TYPE IF EXISTS "ChargeKind"`);

    // Restore NOT NULL planId — delete any remaining nulls first.
    await queryRunner.query(`DELETE FROM "Charge" WHERE "planId" IS NULL`);
    await queryRunner.query(
      `ALTER TABLE "Charge" ALTER COLUMN "planId" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "Charge" ALTER COLUMN "period" TYPE VARCHAR(10)`,
    );

    await queryRunner.query(`
      ALTER TABLE "Charge"
      ADD CONSTRAINT "Charge_memberId_planId_period_key"
      UNIQUE ("memberId", "planId", "period")
    `);

    await queryRunner.query(
      `ALTER TABLE "Modality" DROP CONSTRAINT IF EXISTS "Modality_priceGroupId_fkey"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "Modality_priceGroupId_idx"`,
    );
    await queryRunner.query(
      `ALTER TABLE "Modality" DROP COLUMN IF EXISTS "priceGroupId"`,
    );

    await queryRunner.query(`DROP TABLE IF EXISTS "BillingSettings"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "PriceGroup"`);
  }
}
