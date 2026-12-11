import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Editable «O clube» section on the homepage: heading, history-link label, and
 * three pillar cards (icon + title + text). All columns nullable — NULL keeps
 * the current UI_COPY fallback on the public site.
 */
export class HomeClubPillars1768700000000 implements MigrationInterface {
  name = "HomeClubPillars1768700000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "SiteHome"
        ADD COLUMN IF NOT EXISTS "clubHeading" TEXT NULL,
        ADD COLUMN IF NOT EXISTS "clubLinkLabel" TEXT NULL,
        ADD COLUMN IF NOT EXISTS "clubPillar1Icon" TEXT NULL,
        ADD COLUMN IF NOT EXISTS "clubPillar1Title" TEXT NULL,
        ADD COLUMN IF NOT EXISTS "clubPillar1Text" TEXT NULL,
        ADD COLUMN IF NOT EXISTS "clubPillar2Icon" TEXT NULL,
        ADD COLUMN IF NOT EXISTS "clubPillar2Title" TEXT NULL,
        ADD COLUMN IF NOT EXISTS "clubPillar2Text" TEXT NULL,
        ADD COLUMN IF NOT EXISTS "clubPillar3Icon" TEXT NULL,
        ADD COLUMN IF NOT EXISTS "clubPillar3Title" TEXT NULL,
        ADD COLUMN IF NOT EXISTS "clubPillar3Text" TEXT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "SiteHome"
        DROP COLUMN IF EXISTS "clubHeading",
        DROP COLUMN IF EXISTS "clubLinkLabel",
        DROP COLUMN IF EXISTS "clubPillar1Icon",
        DROP COLUMN IF EXISTS "clubPillar1Title",
        DROP COLUMN IF EXISTS "clubPillar1Text",
        DROP COLUMN IF EXISTS "clubPillar2Icon",
        DROP COLUMN IF EXISTS "clubPillar2Title",
        DROP COLUMN IF EXISTS "clubPillar2Text",
        DROP COLUMN IF EXISTS "clubPillar3Icon",
        DROP COLUMN IF EXISTS "clubPillar3Title",
        DROP COLUMN IF EXISTS "clubPillar3Text"
    `);
  }
}
