import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * `Member.leftAt`: Lisbon date the athlete stopped (status ACTIVE → PAUSED / LEFT), for the
 * «Saídas por mês» statistic. Before this column the statistic used `updatedAt`, which any
 * later edit moves. Backfill for members already PAUSED / LEFT, best data first:
 * 1. the latest audited status change from ACTIVE to PAUSED / LEFT (MEMBER_UPDATED or
 *    MEMBER_ARCHIVED), as a Lisbon date;
 * 2. otherwise `updatedAt` as a Lisbon date.
 * Timestamps are stored as UTC without time zone, hence `AT TIME ZONE 'UTC'` first.
 */
export class MemberLeftAt1770100000000 implements MigrationInterface {
  name = "MemberLeftAt1770100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "Member" ADD COLUMN IF NOT EXISTS "leftAt" DATE`);
    await queryRunner.query(`
      UPDATE "Member" m
      SET "leftAt" = COALESCE(
        (
          SELECT ((a."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Lisbon')::date
            FROM "AuditLog" a
           WHERE a."entityType" = 'Member'
             AND a."entityId" = m.id
             AND a.action IN ('MEMBER_UPDATED', 'MEMBER_ARCHIVED')
             AND a.metadata ->> 'statusTo' IN ('PAUSED', 'LEFT')
             AND COALESCE(a.metadata ->> 'statusFrom', 'ACTIVE') = 'ACTIVE'
           ORDER BY a."createdAt" DESC
           LIMIT 1
        ),
        ((m."updatedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Lisbon')::date
      )
      WHERE m.status IN ('PAUSED', 'LEFT') AND m."leftAt" IS NULL
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "Member_isAthlete_leftAt_idx" ON "Member" ("isAthlete", "leftAt")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "Member_isAthlete_leftAt_idx"`);
    await queryRunner.query(`ALTER TABLE "Member" DROP COLUMN IF EXISTS "leftAt"`);
  }
}
