import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Association map pin coordinates (WGS84) for /associacao «Onde estamos».
 * Nullable until set in admin; never fall back to gym ContactSettings coords.
 */
export class AssociationCoordinates1768600000000 implements MigrationInterface {
  name = "AssociationCoordinates1768600000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        ADD COLUMN IF NOT EXISTS "associationLatitude" NUMERIC(10,7) NULL,
        ADD COLUMN IF NOT EXISTS "associationLongitude" NUMERIC(10,7) NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        DROP COLUMN IF EXISTS "associationLatitude",
        DROP COLUMN IF EXISTS "associationLongitude"
    `);
  }
}
