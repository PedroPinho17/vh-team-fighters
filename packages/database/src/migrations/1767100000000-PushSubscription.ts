import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * «Notificações no dispositivo» (Web Push): one row per browser / device of a signed-in
 * backoffice user, and the PUSH channel for «Enviar notificação» recipients.
 *
 * down: PUSH recipient rows are deleted (they only exist for the app channel) and the
 * NotificationRecipientChannel enum is rebuilt without PUSH; the table is dropped.
 */
export class PushSubscription1767100000000 implements MigrationInterface {
  name = "PushSubscription1767100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "push_subscription" (
        "id" TEXT NOT NULL,
        "userId" TEXT NOT NULL,
        "endpoint" TEXT NOT NULL,
        "p256dh" TEXT NOT NULL,
        "auth" TEXT NOT NULL,
        "userAgent" VARCHAR(300),
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "lastUsedAt" TIMESTAMP(3),
        CONSTRAINT "push_subscription_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "push_subscription_userId_fkey" FOREIGN KEY ("userId")
          REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "push_subscription_endpoint_key" ON "push_subscription" ("endpoint")`,
    );
    await queryRunner.query(
      `CREATE INDEX "push_subscription_userId_idx" ON "push_subscription" ("userId")`,
    );
    await queryRunner.query(
      `ALTER TYPE "NotificationRecipientChannel" ADD VALUE IF NOT EXISTS 'PUSH'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "NotificationRecipient" WHERE "channel"::text = 'PUSH'`);
    await queryRunner.query(
      `ALTER TYPE "NotificationRecipientChannel" RENAME TO "NotificationRecipientChannel_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "NotificationRecipientChannel" AS ENUM ('EMAIL', 'WHATSAPP')`,
    );
    await queryRunner.query(`
      ALTER TABLE "NotificationRecipient"
        ALTER COLUMN "channel" TYPE "NotificationRecipientChannel"
        USING "channel"::text::"NotificationRecipientChannel"
    `);
    await queryRunner.query(`DROP TYPE "NotificationRecipientChannel_old"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "push_subscription_userId_idx"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "push_subscription_endpoint_key"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "push_subscription"`);
  }
}
