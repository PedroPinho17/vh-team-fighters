import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Public notifications (Web Push for site visitors): the browsers that asked for them, with
 * their topics (events, news, association) and language, and one row per announced item so
 * that each one notifies at most once.
 *
 * Only new tables: no existing row is touched. down drops both.
 */
export class PublicPush1770300000000 implements MigrationInterface {
  name = "PublicPush1770300000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "public_push_subscription" (
        "id" TEXT NOT NULL,
        "endpoint" TEXT NOT NULL,
        "p256dh" TEXT NOT NULL,
        "auth" TEXT NOT NULL,
        "events" BOOLEAN NOT NULL DEFAULT false,
        "news" BOOLEAN NOT NULL DEFAULT false,
        "association" BOOLEAN NOT NULL DEFAULT false,
        "locale" VARCHAR(5) NOT NULL DEFAULT 'pt',
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "lastUsedAt" TIMESTAMP(3),
        CONSTRAINT "public_push_subscription_pkey" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "public_push_subscription_endpoint_key" ON "public_push_subscription" ("endpoint")`,
    );
    await queryRunner.query(`
      CREATE TABLE "public_push_delivery" (
        "id" TEXT NOT NULL,
        "kind" VARCHAR(20) NOT NULL,
        "contentId" TEXT NOT NULL,
        "sent" INTEGER NOT NULL DEFAULT 0,
        "failed" INTEGER NOT NULL DEFAULT 0,
        "removed" INTEGER NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "finishedAt" TIMESTAMP(3),
        CONSTRAINT "public_push_delivery_pkey" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "public_push_delivery_kind_contentId_key" ON "public_push_delivery" ("kind", "contentId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "public_push_delivery_kind_contentId_key"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "public_push_delivery"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public_push_subscription_endpoint_key"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "public_push_subscription"`);
  }
}
