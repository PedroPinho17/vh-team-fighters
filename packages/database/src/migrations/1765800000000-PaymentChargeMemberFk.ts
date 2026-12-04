import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Guarantee Payment.memberId always matches Charge.memberId.
 *
 * Trade-off: a composite FK Payment(chargeId, memberId) → Charge(id, memberId)
 * is declarative and works for every SQL client. Requires UNIQUE (id, memberId)
 * on Charge (redundant with PK on id, but required as the FK target).
 *
 * Side effect: updating Charge.memberId on a charge that already has payments
 * will fail at the database (no application code does this today).
 *
 * Before adding the constraint, abort with a clear list of bad payment ids if any
 * row already violates the rule (production may not have been audited).
 */
export class PaymentChargeMemberFk1765800000000 implements MigrationInterface {
  name = "PaymentChargeMemberFk1765800000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const mismatches = (await queryRunner.query(`
      SELECT p.id AS "paymentId", p."chargeId", p."memberId" AS "paymentMemberId", c."memberId" AS "chargeMemberId"
      FROM "Payment" p
      JOIN "Charge" c ON c.id = p."chargeId"
      WHERE p."memberId" <> c."memberId"
      ORDER BY p.id
    `)) as Array<{
      paymentId: string;
      chargeId: string;
      paymentMemberId: string;
      chargeMemberId: string;
    }>;

    if (mismatches.length > 0) {
      const detail = mismatches
        .slice(0, 50)
        .map(
          (r) =>
            `${r.paymentId} (charge=${r.chargeId}, payment.memberId=${r.paymentMemberId}, charge.memberId=${r.chargeMemberId})`,
        )
        .join("; ");
      const more = mismatches.length > 50 ? ` …and ${mismatches.length - 50} more` : "";
      throw new Error(
        `Cannot add Payment_charge_member_fkey: ${mismatches.length} payment(s) have memberId ≠ charge.memberId: ${detail}${more}`,
      );
    }

    await queryRunner.query(`
      ALTER TABLE "Charge"
      ADD CONSTRAINT "Charge_id_memberId_key" UNIQUE ("id", "memberId")
    `);

    // Replaces the single-column charge FK: CASCADE still applies when the charge is deleted.
    await queryRunner.query(
      `ALTER TABLE "Payment" DROP CONSTRAINT IF EXISTS "Payment_chargeId_fkey"`,
    );
    await queryRunner.query(`
      ALTER TABLE "Payment"
      ADD CONSTRAINT "Payment_charge_member_fkey"
      FOREIGN KEY ("chargeId", "memberId") REFERENCES "Charge"("id", "memberId")
      ON DELETE CASCADE ON UPDATE NO ACTION
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "Payment" DROP CONSTRAINT IF EXISTS "Payment_charge_member_fkey"`,
    );
    // Restore the original single-column FK from MembersPaymentsCharges.
    await queryRunner.query(`
      ALTER TABLE "Payment"
      ADD CONSTRAINT "Payment_chargeId_fkey"
      FOREIGN KEY ("chargeId") REFERENCES "Charge"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION
    `);
    await queryRunner.query(
      `ALTER TABLE "Charge" DROP CONSTRAINT IF EXISTS "Charge_id_memberId_key"`,
    );
  }
}
