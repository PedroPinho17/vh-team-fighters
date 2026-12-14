import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Modality category (the public assistant groups the modalities it names by it):
 * `Modality.category` TEXT NULL with a CHECK on the fixed list of `@vh/shared`
 * MODALITY_CATEGORIES. Existing modalities stay null (shown under «Outras»).
 *
 * Only adds a nullable column and its CHECK: no existing row changes. down removes both.
 */
export class ModalityCategory1770800000000 implements MigrationInterface {
  name = "ModalityCategory1770800000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "Modality" ADD COLUMN IF NOT EXISTS "category" TEXT NULL`);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "Modality"
          ADD CONSTRAINT "Modality_category_check"
          CHECK ("category" IS NULL OR "category" IN ('MARTIAL_ARTS', 'FITNESS', 'OTHER'));
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "Modality" DROP CONSTRAINT IF EXISTS "Modality_category_check"`);
    await queryRunner.query(`ALTER TABLE "Modality" DROP COLUMN IF EXISTS "category"`);
  }
}
