import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Association logo media key for /associacao hero + map pin.
 * Nullable until set in admin Definições › Associação.
 */
export class AssociationLogo1768900000000 implements MigrationInterface {
  name = "AssociationLogo1768900000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        ADD COLUMN IF NOT EXISTS "associationLogoKey" TEXT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        DROP COLUMN IF EXISTS "associationLogoKey"
    `);
  }
}
