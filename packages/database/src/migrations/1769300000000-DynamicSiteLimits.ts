import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Club-facing display / notify limits on SiteSettings (defaults = today's hardcodes).
 * enrollmentNotifyEmail is admin-only (never public).
 */
export class DynamicSiteLimits1769300000000 implements MigrationInterface {
  name = "DynamicSiteLimits1769300000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        ADD COLUMN IF NOT EXISTS "associationBarDaysBefore" INTEGER NOT NULL DEFAULT 7,
        ADD COLUMN IF NOT EXISTS "enrollmentNotifyEmail" TEXT NULL,
        ADD COLUMN IF NOT EXISTS "scheduleNoticeDaysAhead" INTEGER NOT NULL DEFAULT 14,
        ADD COLUMN IF NOT EXISTS "homeNewsCount" INTEGER NOT NULL DEFAULT 3,
        ADD COLUMN IF NOT EXISTS "homeEventsCount" INTEGER NOT NULL DEFAULT 3,
        ADD COLUMN IF NOT EXISTS "homeFeaturedMax" INTEGER NOT NULL DEFAULT 3,
        ADD COLUMN IF NOT EXISTS "footerSponsorsMax" INTEGER NOT NULL DEFAULT 8,
        ADD COLUMN IF NOT EXISTS "appShortName" TEXT NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        DROP CONSTRAINT IF EXISTS "SiteSettings_associationBarDaysBefore_check",
        DROP CONSTRAINT IF EXISTS "SiteSettings_scheduleNoticeDaysAhead_check",
        DROP CONSTRAINT IF EXISTS "SiteSettings_homeNewsCount_check",
        DROP CONSTRAINT IF EXISTS "SiteSettings_homeEventsCount_check",
        DROP CONSTRAINT IF EXISTS "SiteSettings_homeFeaturedMax_check",
        DROP CONSTRAINT IF EXISTS "SiteSettings_footerSponsorsMax_check",
        DROP CONSTRAINT IF EXISTS "SiteSettings_appShortName_check"
    `);

    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        ADD CONSTRAINT "SiteSettings_associationBarDaysBefore_check"
          CHECK ("associationBarDaysBefore" >= 0 AND "associationBarDaysBefore" <= 60),
        ADD CONSTRAINT "SiteSettings_scheduleNoticeDaysAhead_check"
          CHECK ("scheduleNoticeDaysAhead" >= 1 AND "scheduleNoticeDaysAhead" <= 60),
        ADD CONSTRAINT "SiteSettings_homeNewsCount_check"
          CHECK ("homeNewsCount" >= 1 AND "homeNewsCount" <= 12),
        ADD CONSTRAINT "SiteSettings_homeEventsCount_check"
          CHECK ("homeEventsCount" >= 1 AND "homeEventsCount" <= 12),
        ADD CONSTRAINT "SiteSettings_homeFeaturedMax_check"
          CHECK ("homeFeaturedMax" >= 1 AND "homeFeaturedMax" <= 12),
        ADD CONSTRAINT "SiteSettings_footerSponsorsMax_check"
          CHECK ("footerSponsorsMax" >= 0 AND "footerSponsorsMax" <= 24),
        ADD CONSTRAINT "SiteSettings_appShortName_check"
          CHECK ("appShortName" IS NULL OR char_length("appShortName") <= 12)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        DROP CONSTRAINT IF EXISTS "SiteSettings_associationBarDaysBefore_check",
        DROP CONSTRAINT IF EXISTS "SiteSettings_scheduleNoticeDaysAhead_check",
        DROP CONSTRAINT IF EXISTS "SiteSettings_homeNewsCount_check",
        DROP CONSTRAINT IF EXISTS "SiteSettings_homeEventsCount_check",
        DROP CONSTRAINT IF EXISTS "SiteSettings_homeFeaturedMax_check",
        DROP CONSTRAINT IF EXISTS "SiteSettings_footerSponsorsMax_check",
        DROP CONSTRAINT IF EXISTS "SiteSettings_appShortName_check"
    `);
    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        DROP COLUMN IF EXISTS "associationBarDaysBefore",
        DROP COLUMN IF EXISTS "enrollmentNotifyEmail",
        DROP COLUMN IF EXISTS "scheduleNoticeDaysAhead",
        DROP COLUMN IF EXISTS "homeNewsCount",
        DROP COLUMN IF EXISTS "homeEventsCount",
        DROP COLUMN IF EXISTS "homeFeaturedMax",
        DROP COLUMN IF EXISTS "footerSponsorsMax",
        DROP COLUMN IF EXISTS "appShortName"
    `);
  }
}
