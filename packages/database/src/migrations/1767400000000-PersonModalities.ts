import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Coaches / fighters may belong to several modalities (PersonModality N:N).
 * Person.modalityId stays as the principal modality; existing values are copied into the join
 * table on up. down drops the join table (principal column unchanged so a second up re-copies).
 */
export class PersonModalities1767400000000 implements MigrationInterface {
  name = "PersonModalities1767400000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "PersonModality" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "personId" TEXT NOT NULL,
        "modalityId" TEXT NOT NULL,
        CONSTRAINT "PersonModality_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "PersonModality_personId_modalityId_key" UNIQUE ("personId", "modalityId")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "PersonModality_personId_idx" ON "PersonModality" ("personId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "PersonModality_modalityId_idx" ON "PersonModality" ("modalityId")`,
    );
    await queryRunner.query(`
      ALTER TABLE "PersonModality"
        ADD CONSTRAINT "PersonModality_personId_fkey"
        FOREIGN KEY ("personId") REFERENCES "Person"("id")
        ON DELETE CASCADE ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "PersonModality"
        ADD CONSTRAINT "PersonModality_modalityId_fkey"
        FOREIGN KEY ("modalityId") REFERENCES "Modality"("id")
        ON DELETE RESTRICT ON UPDATE NO ACTION
    `);

    // Existing principal → join row (principal stays on Person.modalityId).
    await queryRunner.query(`
      INSERT INTO "PersonModality" ("personId", "modalityId")
      SELECT p."id", p."modalityId"
      FROM "Person" p
      WHERE p."modalityId" IS NOT NULL
      ON CONFLICT ("personId", "modalityId") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Restore Person.modalityId from the principal when that modality is still in the join;
    // otherwise (empty principal or orphaned) take the lowest modalityId among join rows.
    await queryRunner.query(`
      UPDATE "Person" AS p
      SET "modalityId" = COALESCE(
        (
          SELECT pm."modalityId"
          FROM "PersonModality" pm
          WHERE pm."personId" = p."id"
            AND p."modalityId" IS NOT NULL
            AND pm."modalityId" = p."modalityId"
          LIMIT 1
        ),
        (
          SELECT pm."modalityId"
          FROM "PersonModality" pm
          WHERE pm."personId" = p."id"
          ORDER BY pm."modalityId"
          LIMIT 1
        )
      )
      WHERE EXISTS (
        SELECT 1 FROM "PersonModality" pm WHERE pm."personId" = p."id"
      )
    `);

    await queryRunner.query(`DROP INDEX IF EXISTS "PersonModality_modalityId_idx"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "PersonModality_personId_idx"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "PersonModality"`);
  }
}
