import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * One-off schedule exceptions (holidays / special hours) that override the recurring
 * weekly TrainingSlot grid for a date range without editing the weekly slots.
 */
export class ScheduleException1767800000000 implements MigrationInterface {
  name = "ScheduleException1767800000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "ScheduleExceptionKind" AS ENUM ('CLOSED', 'SPECIAL_HOURS')`,
    );
    await queryRunner.query(`
      CREATE TABLE "ScheduleException" (
        "id" TEXT NOT NULL,
        "startDate" DATE NOT NULL,
        "endDate" DATE NOT NULL,
        "kind" "ScheduleExceptionKind" NOT NULL,
        "title" VARCHAR(200) NOT NULL,
        "note" TEXT,
        "specialStartTime" VARCHAR(5),
        "specialEndTime" VARCHAR(5),
        "published" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "ScheduleException_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "ScheduleException_dates_chk" CHECK ("endDate" >= "startDate")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "ScheduleException_startDate_idx" ON "ScheduleException" ("startDate")`,
    );
    await queryRunner.query(
      `CREATE INDEX "ScheduleException_published_dates_idx" ON "ScheduleException" ("published", "startDate", "endDate")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "ScheduleException_published_dates_idx"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "ScheduleException_startDate_idx"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ScheduleException"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "ScheduleExceptionKind"`);
  }
}
