import type { MigrationInterface, QueryRunner } from "typeorm";

/** Configurable email appearance: theme, logo layout, footer image, text alignment, signature. */
export class EmailLayoutAppearance1767600000000 implements MigrationInterface {
  name = "EmailLayoutAppearance1767600000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "EmailLayout"
        ADD COLUMN IF NOT EXISTS "theme" TEXT NOT NULL DEFAULT 'light',
        ADD COLUMN IF NOT EXISTS "logoPosition" TEXT NOT NULL DEFAULT 'center',
        ADD COLUMN IF NOT EXISTS "logoSize" TEXT NOT NULL DEFAULT 'medium',
        ADD COLUMN IF NOT EXISTS "footerImageKey" TEXT,
        ADD COLUMN IF NOT EXISTS "footerImagePosition" TEXT NOT NULL DEFAULT 'center',
        ADD COLUMN IF NOT EXISTS "footerImageLinkUrl" TEXT,
        ADD COLUMN IF NOT EXISTS "textAlign" TEXT NOT NULL DEFAULT 'left',
        ADD COLUMN IF NOT EXISTS "signature" TEXT NOT NULL DEFAULT E'Cumprimentos,\\nVH Team Fighters'
    `);
    await queryRunner.query(`
      ALTER TABLE "EmailLayout"
        ADD CONSTRAINT "EmailLayout_theme_check" CHECK ("theme" IN ('light', 'dark')),
        ADD CONSTRAINT "EmailLayout_logoPosition_check" CHECK ("logoPosition" IN ('left', 'center', 'right')),
        ADD CONSTRAINT "EmailLayout_logoSize_check" CHECK ("logoSize" IN ('small', 'medium', 'large')),
        ADD CONSTRAINT "EmailLayout_footerImagePosition_check" CHECK ("footerImagePosition" IN ('left', 'center', 'right')),
        ADD CONSTRAINT "EmailLayout_textAlign_check" CHECK ("textAlign" IN ('left', 'center'))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "EmailLayout"
        DROP CONSTRAINT IF EXISTS "EmailLayout_textAlign_check",
        DROP CONSTRAINT IF EXISTS "EmailLayout_footerImagePosition_check",
        DROP CONSTRAINT IF EXISTS "EmailLayout_logoSize_check",
        DROP CONSTRAINT IF EXISTS "EmailLayout_logoPosition_check",
        DROP CONSTRAINT IF EXISTS "EmailLayout_theme_check"
    `);
    await queryRunner.query(`
      ALTER TABLE "EmailLayout"
        DROP COLUMN IF EXISTS "signature",
        DROP COLUMN IF EXISTS "textAlign",
        DROP COLUMN IF EXISTS "footerImageLinkUrl",
        DROP COLUMN IF EXISTS "footerImagePosition",
        DROP COLUMN IF EXISTS "footerImageKey",
        DROP COLUMN IF EXISTS "logoSize",
        DROP COLUMN IF EXISTS "logoPosition",
        DROP COLUMN IF EXISTS "theme"
    `);
  }
}