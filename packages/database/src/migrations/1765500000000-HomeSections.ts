import type { MigrationInterface, QueryRunner } from "typeorm";

/** Phase 7B: homepage section toggles/order and quick-info CMS fields. */
export class HomeSections1765500000000 implements MigrationInterface {
  name = "HomeSections1765500000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "SiteHome"
        ADD COLUMN IF NOT EXISTS "clubIntro" TEXT NULL,
        ADD COLUMN IF NOT EXISTS "quickInfoCtaLabel" TEXT NULL,
        ADD COLUMN IF NOT EXISTS "sectionOrder" JSONB NOT NULL DEFAULT '["club","modalities","schedule","people","plans","newsEvents","sponsors","faq","contact"]'::jsonb,
        ADD COLUMN IF NOT EXISTS "sectionVisibility" JSONB NOT NULL DEFAULT '{"club":true,"modalities":true,"schedule":true,"people":true,"plans":true,"newsEvents":true,"sponsors":true,"faq":true,"contact":true}'::jsonb
    `);

    await queryRunner.query(`
      UPDATE "SiteHome"
      SET "clubIntro" = "bodyText"
      WHERE "clubIntro" IS NULL AND "bodyText" IS NOT NULL AND "bodyText" <> ''
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "SiteHome"
        DROP COLUMN IF EXISTS "clubIntro",
        DROP COLUMN IF EXISTS "quickInfoCtaLabel",
        DROP COLUMN IF EXISTS "sectionOrder",
        DROP COLUMN IF EXISTS "sectionVisibility"
    `);
  }
}
