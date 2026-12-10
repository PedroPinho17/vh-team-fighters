import type { MigrationInterface, QueryRunner } from "typeorm";

/** Association post category: enum → optional varchar (free text, legacy enum values kept). */
export class AssociationPostCategoryVarchar1768100000000 implements MigrationInterface {
  name = "AssociationPostCategoryVarchar1768100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "AssociationPost"
      ALTER COLUMN "category" TYPE VARCHAR(80) USING "category"::text
    `);
    await queryRunner.query(`
      ALTER TABLE "AssociationPost"
      ALTER COLUMN "category" DROP NOT NULL
    `);
    await queryRunner.query(`DROP TYPE IF EXISTS "AssociationPostCategory"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "AssociationPostCategory" AS ENUM ('NOITE_TEMATICA', 'EMENTA', 'ATIVIDADE')`,
    );
    await queryRunner.query(`
      UPDATE "AssociationPost"
      SET "category" = 'ATIVIDADE'
      WHERE "category" IS NULL
         OR "category" NOT IN ('NOITE_TEMATICA', 'EMENTA', 'ATIVIDADE')
    `);
    await queryRunner.query(`
      ALTER TABLE "AssociationPost"
      ALTER COLUMN "category" TYPE "AssociationPostCategory"
      USING "category"::"AssociationPostCategory"
    `);
    await queryRunner.query(`
      ALTER TABLE "AssociationPost"
      ALTER COLUMN "category" SET NOT NULL
    `);
  }
}