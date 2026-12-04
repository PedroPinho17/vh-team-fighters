import type { MigrationInterface, QueryRunner } from "typeorm";

/** Phase 7A: club history page — milestones timeline + founding meta on SiteSettings. */
export class ClubHistory1765400000000 implements MigrationInterface {
  name = "ClubHistory1765400000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        ADD COLUMN IF NOT EXISTS "historyFoundedYear" INTEGER NULL,
        ADD COLUMN IF NOT EXISTS "historyFounderName" TEXT NULL
    `);

    await queryRunner.query(`
      CREATE TABLE "HistoryMilestone" (
        "id" TEXT NOT NULL,
        "year" INTEGER NOT NULL,
        "title" TEXT NOT NULL,
        "body" TEXT NOT NULL,
        "imageKey" TEXT NULL,
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "HistoryMilestone_pkey" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "HistoryMilestone_sortOrder_idx" ON "HistoryMilestone" ("sortOrder")
    `);

    await queryRunner.query(`
      INSERT INTO "ModuleFlag" ("key", "enabled", "updatedAt")
      VALUES ('history', true, CURRENT_TIMESTAMP)
      ON CONFLICT ("key") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "HistoryMilestone_sortOrder_idx"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "HistoryMilestone"`);
    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        DROP COLUMN IF EXISTS "historyFoundedYear",
        DROP COLUMN IF EXISTS "historyFounderName"
    `);
    await queryRunner.query(`DELETE FROM "ModuleFlag" WHERE "key" = 'history'`);
  }
}
