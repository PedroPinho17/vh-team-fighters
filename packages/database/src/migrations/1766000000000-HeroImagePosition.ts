import type { MigrationInterface, QueryRunner } from "typeorm";

/** Optional CSS background-position for the homepage hero image. */
export class HeroImagePosition1766000000000 implements MigrationInterface {
  name = "HeroImagePosition1766000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "SiteHome"
        ADD COLUMN IF NOT EXISTS "heroImagePosition" TEXT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "SiteHome"
        DROP COLUMN IF EXISTS "heroImagePosition"
    `);
  }
}
