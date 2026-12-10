import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Optional two-line brand wordmark beside the crest in the public header.
 * Defaults keep the current «VH TEAM» / «FIGHTERS» lockup.
 */
export class HeaderBrandWordmark1768500000000 implements MigrationInterface {
  name = "HeaderBrandWordmark1768500000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        ADD COLUMN IF NOT EXISTS "headerBrandLine1" TEXT NOT NULL DEFAULT 'VH TEAM',
        ADD COLUMN IF NOT EXISTS "headerBrandLine2" TEXT NOT NULL DEFAULT 'FIGHTERS'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        DROP COLUMN IF EXISTS "headerBrandLine1",
        DROP COLUMN IF EXISTS "headerBrandLine2"
    `);
  }
}
