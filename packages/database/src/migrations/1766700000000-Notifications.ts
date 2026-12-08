import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * «Enviar notificação»: a Notification (template + audience) and one NotificationRecipient
 * per person and channel (rendered message + delivery state). Email goes through the
 * existing BullMQ mail queue; WhatsApp is opened by hand (wa.me), never sent by an API.
 * BillingSettings."whatsappGroupName" is a display-only label for the club group.
 */
export class Notifications1766700000000 implements MigrationInterface {
  name = "Notifications1766700000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "NotificationChannel" AS ENUM ('EMAIL', 'WHATSAPP', 'EMAIL_AND_WHATSAPP', 'WHATSAPP_GROUP')`,
    );
    await queryRunner.query(
      `CREATE TYPE "NotificationAudience" AS ENUM ('MEMBERS', 'UNPAID', 'OVERDUE', 'ACTIVE_ATHLETES', 'MODALITIES', 'WHATSAPP_GROUP')`,
    );
    await queryRunner.query(
      `CREATE TYPE "NotificationRecipientChannel" AS ENUM ('EMAIL', 'WHATSAPP')`,
    );
    await queryRunner.query(
      `CREATE TYPE "NotificationRecipientStatus" AS ENUM ('QUEUED', 'SENT', 'FAILED', 'OPENED', 'MARKED_SENT', 'SKIPPED')`,
    );

    await queryRunner.query(`
      CREATE TABLE "Notification" (
        "id" TEXT NOT NULL,
        "channel" "NotificationChannel" NOT NULL,
        "audienceType" "NotificationAudience" NOT NULL,
        "audienceParams" JSONB NOT NULL DEFAULT '{}'::jsonb,
        "templateKey" VARCHAR(40) NOT NULL,
        "subject" VARCHAR(200),
        "bodyTemplate" TEXT NOT NULL,
        "createdByUserId" TEXT,
        "emailCount" INTEGER NOT NULL DEFAULT 0,
        "whatsappCount" INTEGER NOT NULL DEFAULT 0,
        "skippedCount" INTEGER NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "Notification_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "Notification_createdByUserId_fkey" FOREIGN KEY ("createdByUserId")
          REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "Notification_createdAt_idx" ON "Notification" ("createdAt")`,
    );

    await queryRunner.query(`
      CREATE TABLE "NotificationRecipient" (
        "id" TEXT NOT NULL,
        "notificationId" TEXT NOT NULL,
        "memberId" TEXT NOT NULL,
        "channel" "NotificationRecipientChannel" NOT NULL,
        "status" "NotificationRecipientStatus" NOT NULL DEFAULT 'QUEUED',
        "destination" VARCHAR(320),
        "renderedSubject" VARCHAR(300),
        "renderedBody" TEXT NOT NULL,
        "error" TEXT,
        "sentAt" TIMESTAMP(3),
        "openedAt" TIMESTAMP(3),
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "NotificationRecipient_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "NotificationRecipient_notificationId_fkey" FOREIGN KEY ("notificationId")
          REFERENCES "Notification"("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "NotificationRecipient_memberId_fkey" FOREIGN KEY ("memberId")
          REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "NotificationRecipient_notification_member_channel_key" ON "NotificationRecipient" ("notificationId", "memberId", "channel")`,
    );
    await queryRunner.query(
      `CREATE INDEX "NotificationRecipient_memberId_createdAt_idx" ON "NotificationRecipient" ("memberId", "createdAt")`,
    );

    await queryRunner.query(
      `ALTER TABLE "BillingSettings" ADD COLUMN IF NOT EXISTS "whatsappGroupName" VARCHAR(120)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "BillingSettings" DROP COLUMN IF EXISTS "whatsappGroupName"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "NotificationRecipient"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "Notification"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "NotificationRecipientStatus"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "NotificationRecipientChannel"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "NotificationAudience"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "NotificationChannel"`);
  }
}
