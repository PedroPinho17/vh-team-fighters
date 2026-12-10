import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Graduations & belts: per-modality rank scales, athlete current ranks,
 * call-up sessions with candidates and Pass/Fail/Absent outcomes.
 */
export class Graduations1768000000000 implements MigrationInterface {
  name = "Graduations1768000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "GraduationRank" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "modalityId" TEXT NOT NULL,
        "name" VARCHAR(80) NOT NULL,
        "colorHex" VARCHAR(7) NOT NULL DEFAULT '#F8FAFC',
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "GraduationRank_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "GraduationRank_modalityId_fkey"
          FOREIGN KEY ("modalityId") REFERENCES "Modality"("id") ON DELETE CASCADE ON UPDATE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "GraduationRank_modalityId_sortOrder_idx" ON "GraduationRank" ("modalityId", "sortOrder")`,
    );

    await queryRunner.query(`
      CREATE TABLE "MemberGraduation" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "memberId" TEXT NOT NULL,
        "modalityId" TEXT NOT NULL,
        "currentRankId" UUID,
        "promotedAt" DATE,
        "showOnPublicPage" BOOLEAN NOT NULL DEFAULT false,
        "notes" TEXT,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "MemberGraduation_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "MemberGraduation_memberId_modalityId_key" UNIQUE ("memberId", "modalityId"),
        CONSTRAINT "MemberGraduation_memberId_fkey"
          FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "MemberGraduation_modalityId_fkey"
          FOREIGN KEY ("modalityId") REFERENCES "Modality"("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "MemberGraduation_currentRankId_fkey"
          FOREIGN KEY ("currentRankId") REFERENCES "GraduationRank"("id") ON DELETE SET NULL ON UPDATE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "GraduationSession" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "modalityId" TEXT NOT NULL,
        "title" VARCHAR(160) NOT NULL,
        "examDate" DATE NOT NULL,
        "examTime" VARCHAR(10),
        "location" VARCHAR(200),
        "priceCents" INTEGER NOT NULL DEFAULT 0,
        "notes" TEXT,
        "status" VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
        "notificationId" TEXT,
        "notifiedAt" TIMESTAMPTZ,
        "completedAt" TIMESTAMPTZ,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "GraduationSession_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "GraduationSession_priceCents_check" CHECK ("priceCents" >= 0),
        CONSTRAINT "GraduationSession_status_check" CHECK ("status" IN ('DRAFT', 'NOTIFIED', 'COMPLETED')),
        CONSTRAINT "GraduationSession_modalityId_fkey"
          FOREIGN KEY ("modalityId") REFERENCES "Modality"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
        CONSTRAINT "GraduationSession_notificationId_fkey"
          FOREIGN KEY ("notificationId") REFERENCES "Notification"("id") ON DELETE SET NULL ON UPDATE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "GraduationSessionCandidate" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "sessionId" UUID NOT NULL,
        "memberId" TEXT NOT NULL,
        "startingRankId" UUID,
        "targetRankId" UUID,
        "outcome" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
        "awardedRankId" UUID,
        "notes" TEXT,
        "decidedAt" TIMESTAMPTZ,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "GraduationSessionCandidate_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "GraduationSessionCandidate_sessionId_memberId_key" UNIQUE ("sessionId", "memberId"),
        CONSTRAINT "GraduationSessionCandidate_outcome_check"
          CHECK ("outcome" IN ('PENDING', 'PASSED', 'FAILED', 'ABSENT')),
        CONSTRAINT "GraduationSessionCandidate_sessionId_fkey"
          FOREIGN KEY ("sessionId") REFERENCES "GraduationSession"("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "GraduationSessionCandidate_memberId_fkey"
          FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "GraduationSessionCandidate_startingRankId_fkey"
          FOREIGN KEY ("startingRankId") REFERENCES "GraduationRank"("id") ON DELETE SET NULL ON UPDATE CASCADE,
        CONSTRAINT "GraduationSessionCandidate_targetRankId_fkey"
          FOREIGN KEY ("targetRankId") REFERENCES "GraduationRank"("id") ON DELETE SET NULL ON UPDATE CASCADE,
        CONSTRAINT "GraduationSessionCandidate_awardedRankId_fkey"
          FOREIGN KEY ("awardedRankId") REFERENCES "GraduationRank"("id") ON DELETE SET NULL ON UPDATE CASCADE
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "GraduationSessionCandidate"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "GraduationSession"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "MemberGraduation"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "GraduationRank_modalityId_sortOrder_idx"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "GraduationRank"`);
  }
}
