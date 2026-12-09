import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Schedule slots may link to several catalogue modalities (TrainingSlotModality N:N).
 * Free-text slots keep TrainingSlot.modality with no join rows.
 * up copies existing TrainingSlot.modalityId into the join; down restores empty
 * modalityId from the join then drops the table.
 */
export class TrainingSlotModalities1767500000000 implements MigrationInterface {
  name = "TrainingSlotModalities1767500000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "TrainingSlotModality" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "slotId" TEXT NOT NULL,
        "modalityId" TEXT NOT NULL,
        CONSTRAINT "TrainingSlotModality_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "TrainingSlotModality_slotId_modalityId_key" UNIQUE ("slotId", "modalityId")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "TrainingSlotModality_slotId_idx" ON "TrainingSlotModality" ("slotId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "TrainingSlotModality_modalityId_idx" ON "TrainingSlotModality" ("modalityId")`,
    );
    await queryRunner.query(`
      ALTER TABLE "TrainingSlotModality"
        ADD CONSTRAINT "TrainingSlotModality_slotId_fkey"
        FOREIGN KEY ("slotId") REFERENCES "TrainingSlot"("id")
        ON DELETE CASCADE ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "TrainingSlotModality"
        ADD CONSTRAINT "TrainingSlotModality_modalityId_fkey"
        FOREIGN KEY ("modalityId") REFERENCES "Modality"("id")
        ON DELETE RESTRICT ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      INSERT INTO "TrainingSlotModality" ("slotId", "modalityId")
      SELECT ts."id", ts."modalityId"
      FROM "TrainingSlot" ts
      WHERE ts."modalityId" IS NOT NULL
      ON CONFLICT ("slotId", "modalityId") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Deterministic restore: lowest Modality."order", then name, then id (no principal on slots).
    await queryRunner.query(`
      UPDATE "TrainingSlot" AS ts
      SET "modalityId" = picked."modalityId"
      FROM (
        SELECT DISTINCT ON (tsm."slotId") tsm."slotId", tsm."modalityId"
        FROM "TrainingSlotModality" tsm
        INNER JOIN "Modality" m ON m."id" = tsm."modalityId"
        ORDER BY tsm."slotId", m."order" ASC, m."name" ASC, tsm."modalityId" ASC
      ) AS picked
      WHERE ts."id" = picked."slotId"
        AND ts."modalityId" IS NULL
    `);

    await queryRunner.query(`DROP INDEX IF EXISTS "TrainingSlotModality_modalityId_idx"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "TrainingSlotModality_slotId_idx"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "TrainingSlotModality"`);
  }
}
