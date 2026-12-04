import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * ContentTranslation.updatedBy referenced an admin only by convention. Make it a real
 * foreign key so a deleted user can never leave a dangling id: the translation stays and
 * the author becomes unknown (ON DELETE SET NULL).
 */
export class ContentTranslationUpdatedByFk1765700000000 implements MigrationInterface {
  name = "ContentTranslationUpdatedByFk1765700000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Rows written before the constraint may point at users that no longer exist.
    await queryRunner.query(`
      UPDATE "ContentTranslation" AS ct
      SET "updatedBy" = NULL
      WHERE ct."updatedBy" IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM "user" AS u WHERE u."id" = ct."updatedBy")
    `);
    await queryRunner.query(`
      ALTER TABLE "ContentTranslation"
      ADD CONSTRAINT "ContentTranslation_updatedBy_fkey"
      FOREIGN KEY ("updatedBy") REFERENCES "user"("id")
      ON DELETE SET NULL ON UPDATE CASCADE
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "ContentTranslation" DROP CONSTRAINT IF EXISTS "ContentTranslation_updatedBy_fkey"`,
    );
  }
}
