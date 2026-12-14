import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Backoffice login image: `SiteHome.loginImageKey` (image in `branding/`). Null keeps the
 * login page as before: it shows the homepage hero image.
 *
 * Only adds a nullable column: no existing row changes. down removes it.
 */
export class LoginImage1770500000000 implements MigrationInterface {
  name = "LoginImage1770500000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "SiteHome" ADD COLUMN IF NOT EXISTS "loginImageKey" TEXT`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "SiteHome" DROP COLUMN IF EXISTS "loginImageKey"`);
  }
}
