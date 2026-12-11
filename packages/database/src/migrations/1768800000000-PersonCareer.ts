import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Coach / fighter career: Person career meta (CV, experience, rank, club years) plus
 * PersonMilestone and PersonCredential child tables (CASCADE on Person delete).
 */
export class PersonCareer1768800000000 implements MigrationInterface {
  name = "PersonCareer1768800000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "Person"
        ADD COLUMN IF NOT EXISTS "cvPdfKey" TEXT NULL,
        ADD COLUMN IF NOT EXISTS "yearsExperience" INTEGER NULL,
        ADD COLUMN IF NOT EXISTS "rank" TEXT NULL,
        ADD COLUMN IF NOT EXISTS "foundedYear" INTEGER NULL,
        ADD COLUMN IF NOT EXISTS "championsSinceYear" INTEGER NULL
    `);

    await queryRunner.query(`
      CREATE TABLE "PersonMilestone" (
        "id" TEXT NOT NULL,
        "personId" TEXT NOT NULL,
        "year" INTEGER NOT NULL,
        "title" TEXT NOT NULL,
        "detail" TEXT NULL,
        "highlight" BOOLEAN NOT NULL DEFAULT false,
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "PersonMilestone_pkey" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "PersonMilestone_personId_idx" ON "PersonMilestone" ("personId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "PersonMilestone_sortOrder_idx" ON "PersonMilestone" ("sortOrder")`,
    );
    await queryRunner.query(`
      ALTER TABLE "PersonMilestone"
        ADD CONSTRAINT "PersonMilestone_personId_fkey"
        FOREIGN KEY ("personId") REFERENCES "Person"("id")
        ON DELETE CASCADE ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      CREATE TABLE "PersonCredential" (
        "id" TEXT NOT NULL,
        "personId" TEXT NOT NULL,
        "title" TEXT NOT NULL,
        "issuer" TEXT NULL,
        "year" INTEGER NULL,
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "PersonCredential_pkey" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "PersonCredential_personId_idx" ON "PersonCredential" ("personId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "PersonCredential_sortOrder_idx" ON "PersonCredential" ("sortOrder")`,
    );
    await queryRunner.query(`
      ALTER TABLE "PersonCredential"
        ADD CONSTRAINT "PersonCredential_personId_fkey"
        FOREIGN KEY ("personId") REFERENCES "Person"("id")
        ON DELETE CASCADE ON UPDATE NO ACTION
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "PersonCredential_sortOrder_idx"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "PersonCredential_personId_idx"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "PersonCredential"`);

    await queryRunner.query(`DROP INDEX IF EXISTS "PersonMilestone_sortOrder_idx"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "PersonMilestone_personId_idx"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "PersonMilestone"`);

    await queryRunner.query(`
      ALTER TABLE "Person"
        DROP COLUMN IF EXISTS "cvPdfKey",
        DROP COLUMN IF EXISTS "yearsExperience",
        DROP COLUMN IF EXISTS "rank",
        DROP COLUMN IF EXISTS "foundedYear",
        DROP COLUMN IF EXISTS "championsSinceYear"
    `);
  }
}
