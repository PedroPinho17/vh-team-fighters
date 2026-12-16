import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * «Quem lidera o clube» on /historia: the president card and the founder card, managed
 * from /admin/historia. New `SiteSettings` columns only:
 *   - leadershipEnabled BOOLEAN DEFAULT false (the section starts hidden)
 *   - leadershipShowFounder BOOLEAN DEFAULT true
 *   - leadershipTitle, leadershipIntro, presidentName, presidentRoleLabel,
 *     presidentQuote, presidentPhotoKey, founderBlurb TEXT NULL
 *
 * Additive only: no rename, no drop, no existing value changes. down removes the columns.
 */
const TEXT_COLUMNS = [
  "leadershipTitle",
  "leadershipIntro",
  "presidentName",
  "presidentRoleLabel",
  "presidentQuote",
  "presidentPhotoKey",
  "founderBlurb",
] as const;

export class HistoryLeadership1770900000000 implements MigrationInterface {
  name = "HistoryLeadership1770900000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "SiteSettings" ADD COLUMN IF NOT EXISTS "leadershipEnabled" BOOLEAN NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "SiteSettings" ADD COLUMN IF NOT EXISTS "leadershipShowFounder" BOOLEAN NOT NULL DEFAULT true`,
    );
    for (const column of TEXT_COLUMNS) {
      await queryRunner.query(`ALTER TABLE "SiteSettings" ADD COLUMN IF NOT EXISTS "${column}" TEXT NULL`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const column of [...TEXT_COLUMNS].reverse()) {
      await queryRunner.query(`ALTER TABLE "SiteSettings" DROP COLUMN IF EXISTS "${column}"`);
    }
    await queryRunner.query(`ALTER TABLE "SiteSettings" DROP COLUMN IF EXISTS "leadershipShowFounder"`);
    await queryRunner.query(`ALTER TABLE "SiteSettings" DROP COLUMN IF EXISTS "leadershipEnabled"`);
  }
}
