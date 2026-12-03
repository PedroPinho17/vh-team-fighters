import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Phase 6A: athlete ficha fields, Member↔Modality enrolment, and a modality
 * foreign key on training slots (text column kept for backwards compatibility).
 */
export class MemberModalitiesAndFicha1765200000000 implements MigrationInterface {
  name = "MemberModalitiesAndFicha1765200000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "Member" ADD COLUMN "photoKey" TEXT`,
    );
    await queryRunner.query(
      `ALTER TABLE "Member" ADD COLUMN "address" TEXT`,
    );
    await queryRunner.query(
      `ALTER TABLE "Member" ADD COLUMN "citizenCardNumber" TEXT`,
    );

    await queryRunner.query(`
      CREATE TABLE "MemberModality" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "memberId" TEXT NOT NULL,
        "modalityId" TEXT NOT NULL,
        "startedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "endedAt" TIMESTAMPTZ,
        CONSTRAINT "MemberModality_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "MemberModality_memberId_modalityId_key" UNIQUE ("memberId", "modalityId")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "MemberModality_memberId_idx" ON "MemberModality"("memberId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "MemberModality_modalityId_idx" ON "MemberModality"("modalityId")`,
    );
    await queryRunner.query(
      `ALTER TABLE "MemberModality" ADD CONSTRAINT "MemberModality_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "MemberModality" ADD CONSTRAINT "MemberModality_modalityId_fkey" FOREIGN KEY ("modalityId") REFERENCES "Modality"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );

    await queryRunner.query(
      `ALTER TABLE "TrainingSlot" ADD COLUMN "modalityId" TEXT`,
    );
    await queryRunner.query(
      `ALTER TABLE "TrainingSlot" ADD CONSTRAINT "TrainingSlot_modalityId_fkey" FOREIGN KEY ("modalityId") REFERENCES "Modality"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `CREATE INDEX "TrainingSlot_modalityId_idx" ON "TrainingSlot"("modalityId")`,
    );

    // Link existing slots whose free-text modality matches a catalogue name.
    // DISTINCT ON keeps the backfill deterministic when two modalities share a name.
    await queryRunner.query(`
      UPDATE "TrainingSlot" AS ts
      SET "modalityId" = matched."id"
      FROM (
        SELECT DISTINCT ON (LOWER(TRIM("name"))) "id", LOWER(TRIM("name")) AS n
        FROM "Modality"
        ORDER BY LOWER(TRIM("name")), "order" ASC, "id" ASC
      ) AS matched
      WHERE LOWER(TRIM(ts."modality")) = matched.n
        AND ts."modalityId" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "TrainingSlot_modalityId_idx"`);
    await queryRunner.query(
      `ALTER TABLE "TrainingSlot" DROP CONSTRAINT "TrainingSlot_modalityId_fkey"`,
    );
    await queryRunner.query(`ALTER TABLE "TrainingSlot" DROP COLUMN "modalityId"`);

    await queryRunner.query(`DROP INDEX "MemberModality_modalityId_idx"`);
    await queryRunner.query(`DROP INDEX "MemberModality_memberId_idx"`);
    await queryRunner.query(`DROP TABLE "MemberModality"`);

    await queryRunner.query(`ALTER TABLE "Member" DROP COLUMN "citizenCardNumber"`);
    await queryRunner.query(`ALTER TABLE "Member" DROP COLUMN "address"`);
    await queryRunner.query(`ALTER TABLE "Member" DROP COLUMN "photoKey"`);
  }
}
