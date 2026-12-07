import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Homepage hero can be a full-bleed photo (BACKGROUND) or a contained emblem
 * beside the copy (FEATURE). Existing rows keep BACKGROUND.
 */
export class HeroImageMode1766500000000 implements MigrationInterface {
  name = "HeroImageMode1766500000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "HeroImageMode" AS ENUM ('BACKGROUND', 'FEATURE')`,
    );
    await queryRunner.query(`
      ALTER TABLE "SiteHome"
        ADD COLUMN IF NOT EXISTS "heroImageMode" "HeroImageMode" NOT NULL DEFAULT 'BACKGROUND'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "SiteHome"
        DROP COLUMN IF EXISTS "heroImageMode"
    `);
    await queryRunner.query(`DROP TYPE IF EXISTS "HeroImageMode"`);
  }
}
