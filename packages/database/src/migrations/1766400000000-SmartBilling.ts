import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Smart billing: PriceGroup + modality mapping, ChargeKind (REGISTRATION|MONTHLY|MEMBERSHIP),
 * suggested/override fields, BillingSettings singleton, nullable Charge.prorationRatio.
 *
 * Duplicate (memberId, kind, period) rows are MERGED (never DELETED with CASCADE of payments):
 * keep the oldest charge, move Payment/ReminderLog, sum amountCents into amount and
 * suggestedAmountCents, then set status from SUM(Payment.amountCents): PAID if paid >= amount,
 * PARTIAL if 0 < paid < amount, PENDING if paid = 0. WAIVED only when every merged row was
 * WAIVED. A mix of WAIVED with open/paid aborts. Merges are irreversible (down does not split them).
 *
 * down refuses only when payments exist on REGISTRATION or plan-less charges.
 * Plan-less MONTHLY charges receive an active TRAINING plan on down.
 *
 * Payment.memberId remains a known denormalization of Charge.memberId (FK-checked on write).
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
    // DROP COLUMN kind also drops Charge_kind_period_idx — recreated after rename.
    await queryRunner.query(`ALTER TABLE "Charge" DROP COLUMN "kind"`);
    await queryRunner.query(
      `ALTER TABLE "Charge" RENAME COLUMN "kind_new" TO "kind"`,
    );
    await queryRunner.query(
      `ALTER TABLE "Charge" ALTER COLUMN "kind" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "Charge_kind_period_idx" ON "Charge"("kind", "period")`,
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

    // "remaining/days" (e.g. 12/31) when the first monthly charge of the Lisbon month was prorated.
    await queryRunner.query(
      `ALTER TABLE "Charge" ADD COLUMN IF NOT EXISTS "prorationRatio" VARCHAR(16)`,
    );

    await queryRunner.query(
      `ALTER TABLE "Charge" DROP CONSTRAINT IF EXISTS "Charge_memberId_planId_period_key"`,
    );

    await this.mergeDuplicateCharges(queryRunner);

    await queryRunner.query(`
      ALTER TABLE "Charge"
      ADD CONSTRAINT "Charge_memberId_kind_period_key"
      UNIQUE ("memberId", "kind", "period")
    `);
  }

  /**
   * Merge legacy duplicates for (memberId, kind, period) without losing payments.
   * Keeps the oldest charge (createdAt, then id); moves Payment + ReminderLog; sums amountCents.
   */
  private async mergeDuplicateCharges(queryRunner: QueryRunner): Promise<void> {
    const groups: Array<{ memberId: string; kind: string; period: string; cnt: string }> =
      await queryRunner.query(`
        SELECT "memberId", "kind"::text AS kind, "period", COUNT(*)::text AS cnt
        FROM "Charge"
        GROUP BY "memberId", "kind", "period"
        HAVING COUNT(*) > 1
        ORDER BY "memberId", "kind", "period"
      `);

    for (const g of groups) {
      const rows: Array<{
        id: string;
        status: string;
        amountCents: number;
        createdAt: Date;
      }> = await queryRunner.query(
        `
        SELECT "id", "status"::text AS status, "amountCents", "createdAt"
        FROM "Charge"
        WHERE "memberId" = $1 AND "kind"::text = $2 AND "period" = $3
        ORDER BY "createdAt" ASC, "id" ASC
        `,
        [g.memberId, g.kind, g.period],
      );

      const statuses = new Set(rows.map((r) => r.status));
      const hasWaived = statuses.has("WAIVED");
      const hasOpenOrPaid = [...statuses].some((s) => s !== "WAIVED");
      if (hasWaived && hasOpenOrPaid) {
        const ids = rows.map((r) => r.id).join(", ");
        throw new Error(
          `SmartBilling: não é possível fundir cobranças duplicadas ` +
            `(memberId=${g.memberId}, kind=${g.kind}, period=${g.period}) ` +
            `com estados mistos WAIVED e abertos/pagos. IDs: ${ids}`,
        );
      }

      const keeper = rows[0]!;
      const dupes = rows.slice(1);
      let totalAmount = Number(keeper.amountCents);

      for (const d of dupes) {
        totalAmount += Number(d.amountCents);
        await queryRunner.query(`UPDATE "Payment" SET "chargeId" = $1 WHERE "chargeId" = $2`, [
          keeper.id,
          d.id,
        ]);
        // ReminderLog may have unique (chargeId, type) for SENT — drop logs on the duplicate
        // when the keeper already has the same type SENT, else re-point.
        await queryRunner.query(
          `
          DELETE FROM "ReminderLog" d
          USING "ReminderLog" k
          WHERE d."chargeId" = $2
            AND k."chargeId" = $1
            AND d."type" = k."type"
            AND d."status" = 'SENT'
            AND k."status" = 'SENT'
            AND d."type" IN ('BEFORE_DUE', 'OVERDUE')
          `,
          [keeper.id, d.id],
        );
        await queryRunner.query(
          `UPDATE "ReminderLog" SET "chargeId" = $1 WHERE "chargeId" = $2`,
          [keeper.id, d.id],
        );
        await queryRunner.query(`DELETE FROM "Charge" WHERE "id" = $1`, [d.id]);
      }

      const paidRows: Array<{ sum: string | number }> = await queryRunner.query(
        `SELECT COALESCE(SUM("amountCents"), 0) AS sum FROM "Payment" WHERE "chargeId" = $1`,
        [keeper.id],
      );
      const paid = Number(paidRows[0]?.sum ?? 0);
      const allWaived = rows.every((r) => r.status === "WAIVED");
      const status = allWaived
        ? "WAIVED"
        : paid >= totalAmount
          ? "PAID"
          : paid > 0
            ? "PARTIAL"
            : "PENDING";

      await queryRunner.query(
        `UPDATE "Charge"
         SET "amountCents" = $1,
             "suggestedAmountCents" = $1,
             "status" = $2::"ChargeStatus"
         WHERE "id" = $3`,
        [totalAmount, status, keeper.id],
      );

      await queryRunner.query(
        `
        INSERT INTO "AuditLog" ("id", "actorUserId", "actorRole", "action", "entityType", "entityId", "metadata", "createdAt")
        VALUES (
          $1,
          NULL,
          NULL,
          'CHARGE_MERGED',
          'Charge',
          $2,
          $3::jsonb,
          CURRENT_TIMESTAMP
        )
        `,
        [
          `mig_merge_${keeper.id}`,
          keeper.id,
          JSON.stringify({
            migration: "SmartBilling1766400000000",
            memberId: g.memberId,
            kind: g.kind,
            period: g.period,
            mergedIds: dupes.map((d) => d.id),
            amountCents: totalAmount,
            suggestedAmountCents: totalAmount,
            status,
            paidCents: paid,
          }),
        ],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const blocking: Array<{ id: string; kind: string; planId: string | null }> =
      await queryRunner.query(`
        SELECT c."id", c."kind"::text AS kind, c."planId"
        FROM "Charge" c
        WHERE EXISTS (SELECT 1 FROM "Payment" p WHERE p."chargeId" = c."id")
          AND (
            c."kind"::text = 'REGISTRATION'
            OR c."planId" IS NULL
          )
        LIMIT 20
      `);
    if (blocking.length > 0) {
      const sample = blocking.map((r) => `${r.id}(${r.kind})`).join(", ");
      throw new Error(
        `SmartBilling down recusado: existem pagamentos em cobranças REGISTRATION ou sem plano. ` +
          `Exemplos: ${sample}. Remova ou reatribua esses pagamentos antes de reverter.`,
      );
    }

    await queryRunner.query(
      `ALTER TABLE "Charge" DROP CONSTRAINT IF EXISTS "Charge_memberId_kind_period_key"`,
    );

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

    // Only drop registration charges that have NO payments (guard above already refused otherwise).
    await queryRunner.query(
      `DELETE FROM "Charge" WHERE "kind"::text = 'REGISTRATION'`,
    );

    await queryRunner.query(
      `ALTER TABLE "Charge" DROP COLUMN IF EXISTS "prorationRatio"`,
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
    await queryRunner.query(`DROP INDEX IF EXISTS "Charge_kind_period_idx"`);
    await queryRunner.query(`ALTER TABLE "Charge" DROP COLUMN "kind"`);
    await queryRunner.query(
      `ALTER TABLE "Charge" RENAME COLUMN "kind_old" TO "kind"`,
    );
    await queryRunner.query(
      `ALTER TABLE "Charge" ALTER COLUMN "kind" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "Charge_kind_period_idx" ON "Charge"("kind", "period")`,
    );
    await queryRunner.query(`DROP TYPE IF EXISTS "ChargeKind"`);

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
