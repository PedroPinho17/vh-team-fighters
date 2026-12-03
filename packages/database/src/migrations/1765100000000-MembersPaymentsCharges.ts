import type { MigrationInterface, QueryRunner } from "typeorm";

/** Phase 2A: Plans, Members, Charges, Payments, AuditLog, ReminderLog. */
export class MembersPaymentsCharges1765100000000 implements MigrationInterface {
  name = "MembersPaymentsCharges1765100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "PlanKind" AS ENUM ('TRAINING', 'MEMBERSHIP')`,
    );
    await queryRunner.query(
      `CREATE TYPE "BillingCycle" AS ENUM ('MONTHLY', 'ANNUAL')`,
    );
    await queryRunner.query(
      `CREATE TYPE "MemberStatus" AS ENUM ('ACTIVE', 'PAUSED', 'LEFT')`,
    );
    await queryRunner.query(
      `CREATE TYPE "ChargeStatus" AS ENUM ('PENDING', 'PAID', 'PARTIAL', 'WAIVED')`,
    );
    await queryRunner.query(
      `CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'MBWAY', 'TRANSFER', 'CARD', 'OTHER')`,
    );
    await queryRunner.query(
      `CREATE TYPE "ReminderType" AS ENUM ('RECEIPT', 'BEFORE_DUE', 'OVERDUE')`,
    );
    await queryRunner.query(
      `CREATE TYPE "ReminderSendStatus" AS ENUM ('SENT', 'FAILED')`,
    );

    await queryRunner.query(`
      CREATE TABLE "Plan" (
        "id" TEXT NOT NULL,
        "name" VARCHAR(120) NOT NULL,
        "description" TEXT,
        "kind" "PlanKind" NOT NULL,
        "billingCycle" "BillingCycle" NOT NULL,
        "amountCents" INTEGER NOT NULL,
        "dueDay" SMALLINT NOT NULL DEFAULT 8,
        "isPublic" BOOLEAN NOT NULL DEFAULT false,
        "active" BOOLEAN NOT NULL DEFAULT true,
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "Plan_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "Plan_amountCents_check" CHECK ("amountCents" >= 0),
        CONSTRAINT "Plan_dueDay_check" CHECK ("dueDay" >= 1 AND "dueDay" <= 28)
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "Plan_kind_active_idx" ON "Plan"("kind", "active")`,
    );
    await queryRunner.query(
      `CREATE INDEX "Plan_active_sortOrder_idx" ON "Plan"("active", "sortOrder")`,
    );

    await queryRunner.query(`
      CREATE TABLE "Member" (
        "id" TEXT NOT NULL,
        "fullName" VARCHAR(200) NOT NULL,
        "email" VARCHAR(320),
        "phone" VARCHAR(40),
        "nif" VARCHAR(20),
        "birthDate" DATE,
        "guardianName" VARCHAR(200),
        "guardianPhone" VARCHAR(40),
        "guardianEmail" VARCHAR(320),
        "isAthlete" BOOLEAN NOT NULL DEFAULT false,
        "isMember" BOOLEAN NOT NULL DEFAULT false,
        "memberNumber" VARCHAR(40),
        "status" "MemberStatus" NOT NULL DEFAULT 'ACTIVE',
        "trainingPlanId" TEXT,
        "membershipPlanId" TEXT,
        "enrollmentId" TEXT,
        "personId" TEXT,
        "notes" TEXT,
        "joinedAt" DATE,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "Member_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "Member_athlete_or_member_check" CHECK ("isAthlete" = true OR "isMember" = true)
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "Member_memberNumber_key" ON "Member"("memberNumber")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "Member_enrollmentId_key" ON "Member"("enrollmentId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "Member_status_idx" ON "Member"("status")`,
    );
    await queryRunner.query(
      `CREATE INDEX "Member_isAthlete_status_idx" ON "Member"("isAthlete", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX "Member_isMember_status_idx" ON "Member"("isMember", "status")`,
    );
    await queryRunner.query(
      `ALTER TABLE "Member" ADD CONSTRAINT "Member_trainingPlanId_fkey" FOREIGN KEY ("trainingPlanId") REFERENCES "Plan"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "Member" ADD CONSTRAINT "Member_membershipPlanId_fkey" FOREIGN KEY ("membershipPlanId") REFERENCES "Plan"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "Member" ADD CONSTRAINT "Member_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "Member" ADD CONSTRAINT "Member_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );

    await queryRunner.query(`
      CREATE TABLE "Charge" (
        "id" TEXT NOT NULL,
        "memberId" TEXT NOT NULL,
        "planId" TEXT NOT NULL,
        "kind" "PlanKind" NOT NULL,
        "period" VARCHAR(10) NOT NULL,
        "amountCents" INTEGER NOT NULL,
        "dueDate" DATE NOT NULL,
        "status" "ChargeStatus" NOT NULL DEFAULT 'PENDING',
        "waivedReason" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "Charge_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "Charge_amountCents_check" CHECK ("amountCents" >= 0),
        CONSTRAINT "Charge_memberId_planId_period_key" UNIQUE ("memberId", "planId", "period")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "Charge_status_dueDate_idx" ON "Charge"("status", "dueDate")`,
    );
    await queryRunner.query(
      `CREATE INDEX "Charge_kind_period_idx" ON "Charge"("kind", "period")`,
    );
    await queryRunner.query(
      `CREATE INDEX "Charge_memberId_idx" ON "Charge"("memberId")`,
    );
    await queryRunner.query(
      `ALTER TABLE "Charge" ADD CONSTRAINT "Charge_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "Charge" ADD CONSTRAINT "Charge_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );

    await queryRunner.query(`
      CREATE TABLE "Payment" (
        "id" TEXT NOT NULL,
        "chargeId" TEXT NOT NULL,
        "memberId" TEXT NOT NULL,
        "amountCents" INTEGER NOT NULL,
        "method" "PaymentMethod" NOT NULL,
        "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "reference" VARCHAR(120),
        "notes" TEXT,
        "recordedByUserId" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "Payment_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "Payment_amountCents_check" CHECK ("amountCents" > 0)
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "Payment_chargeId_idx" ON "Payment"("chargeId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "Payment_memberId_paidAt_idx" ON "Payment"("memberId", "paidAt")`,
    );
    await queryRunner.query(
      `ALTER TABLE "Payment" ADD CONSTRAINT "Payment_chargeId_fkey" FOREIGN KEY ("chargeId") REFERENCES "Charge"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "Payment" ADD CONSTRAINT "Payment_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );

    await queryRunner.query(`
      CREATE TABLE "AuditLog" (
        "id" TEXT NOT NULL,
        "actorUserId" VARCHAR(64),
        "actorRole" VARCHAR(32),
        "action" VARCHAR(80) NOT NULL,
        "entityType" VARCHAR(64) NOT NULL,
        "entityId" VARCHAR(64),
        "metadata" JSONB,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "AuditLog_entityType_createdAt_idx" ON "AuditLog"("entityType", "createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX "AuditLog_actorUserId_createdAt_idx" ON "AuditLog"("actorUserId", "createdAt")`,
    );

    await queryRunner.query(`
      CREATE TABLE "ReminderLog" (
        "id" TEXT NOT NULL,
        "chargeId" TEXT NOT NULL,
        "paymentId" TEXT,
        "type" "ReminderType" NOT NULL,
        "recipientEmail" VARCHAR(320) NOT NULL,
        "status" "ReminderSendStatus" NOT NULL,
        "errorMessage" TEXT,
        "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "ReminderLog_pkey" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "ReminderLog_chargeId_type_idx" ON "ReminderLog"("chargeId", "type")`,
    );
    await queryRunner.query(
      `CREATE INDEX "ReminderLog_paymentId_type_idx" ON "ReminderLog"("paymentId", "type")`,
    );
    await queryRunner.query(`
      CREATE UNIQUE INDEX "ReminderLog_charge_due_sent_key"
      ON "ReminderLog"("chargeId", "type")
      WHERE "type" IN ('BEFORE_DUE', 'OVERDUE') AND "status" = 'SENT'
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "ReminderLog_payment_receipt_sent_key"
      ON "ReminderLog"("paymentId", "type")
      WHERE "type" = 'RECEIPT' AND "status" = 'SENT' AND "paymentId" IS NOT NULL
    `);
    await queryRunner.query(
      `ALTER TABLE "ReminderLog" ADD CONSTRAINT "ReminderLog_chargeId_fkey" FOREIGN KEY ("chargeId") REFERENCES "Charge"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "ReminderLog" ADD CONSTRAINT "ReminderLog_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "ReminderLog"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "AuditLog"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "Payment"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "Charge"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "Member"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "Plan"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "ReminderSendStatus"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "ReminderType"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "PaymentMethod"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "ChargeStatus"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "MemberStatus"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "BillingCycle"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "PlanKind"`);
  }
}
