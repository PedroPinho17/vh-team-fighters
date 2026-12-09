import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * «Mostrar na página inicial» for modalities. The homepage order is the existing "order"
 * column, so only the flag is new. No modality starts featured: the homepage falls back to
 * the first three published modalities until the backoffice picks some.
 *
 * down: drops the column (and with it which modalities were featured).
 */
export class HomeFeaturedModalities1767200000000 implements MigrationInterface {
  name = "HomeFeaturedModalities1767200000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "Modality"
        ADD COLUMN IF NOT EXISTS "featuredOnHome" BOOLEAN NOT NULL DEFAULT false
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "Modality" DROP COLUMN IF EXISTS "featuredOnHome"`);
  }
}
