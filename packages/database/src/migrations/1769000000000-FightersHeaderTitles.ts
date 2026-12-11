import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Editable world-titles KPI for the public /lutadores header.
 * Count is optional (0–999); empty/null hides the second stat. Label is optional
 * (UI falls back to «títulos mundiais» / translations) and is translatable.
 */
export class FightersHeaderTitles1769000000000 implements MigrationInterface {
  name = "FightersHeaderTitles1769000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        ADD COLUMN IF NOT EXISTS "fightersWorldTitlesCount" INTEGER NULL,
        ADD COLUMN IF NOT EXISTS "fightersWorldTitlesLabel" TEXT NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        DROP CONSTRAINT IF EXISTS "SiteSettings_fightersWorldTitlesCount_check"
    `);
    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        ADD CONSTRAINT "SiteSettings_fightersWorldTitlesCount_check"
          CHECK (
            "fightersWorldTitlesCount" IS NULL
            OR (
              "fightersWorldTitlesCount" >= 0
              AND "fightersWorldTitlesCount" <= 999
            )
          )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        DROP CONSTRAINT IF EXISTS "SiteSettings_fightersWorldTitlesCount_check"
    `);
    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        DROP COLUMN IF EXISTS "fightersWorldTitlesCount",
        DROP COLUMN IF EXISTS "fightersWorldTitlesLabel"
    `);
  }
}
