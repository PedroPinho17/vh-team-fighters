import type { MigrationInterface, QueryRunner } from "typeorm";
import { pickUniqueNormalizedMatch } from "../normalize-person-name";

/**
 * Link club founder on História to a Person (COACH) by id.
 * Keeps historyFounderName as legacy text fallback (no longer edited in admin).
 * Backfill: set historyFounderPersonId only when exactly one COACH matches
 * the legacy name (accents/case/spacing ignored).
 */
export class HistoryFounderPerson1769200000000 implements MigrationInterface {
  name = "HistoryFounderPerson1769200000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        ADD COLUMN IF NOT EXISTS "historyFounderPersonId" TEXT NULL
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "SiteSettings_historyFounderPersonId_idx"
        ON "SiteSettings" ("historyFounderPersonId")
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "SiteSettings"
          ADD CONSTRAINT "SiteSettings_historyFounderPersonId_fkey"
          FOREIGN KEY ("historyFounderPersonId") REFERENCES "Person"("id")
          ON DELETE SET NULL ON UPDATE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$
    `);

    const settings = (await queryRunner.query(`
      SELECT "id", "historyFounderName"
      FROM "SiteSettings"
      WHERE "historyFounderName" IS NOT NULL
        AND TRIM("historyFounderName") <> ''
        AND "historyFounderPersonId" IS NULL
    `)) as Array<{ id: string; historyFounderName: string }>;

    if (settings.length === 0) return;

    const coaches = (await queryRunner.query(`
      SELECT "id", "name" FROM "Person" WHERE "role" = 'COACH'
    `)) as Array<{ id: string; name: string }>;

    for (const row of settings) {
      const match = pickUniqueNormalizedMatch(row.historyFounderName, coaches);
      if (match) {
        await queryRunner.query(
          `UPDATE "SiteSettings" SET "historyFounderPersonId" = $1 WHERE "id" = $2`,
          [match.id, row.id],
        );
      } else {
        // eslint-disable-next-line no-console -- migration note for ops
        console.warn(
          `[HistoryFounderPerson] Sem correspondência única de treinador para «${row.historyFounderName}» — deixar NULL.`,
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        DROP CONSTRAINT IF EXISTS "SiteSettings_historyFounderPersonId_fkey"
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS "SiteSettings_historyFounderPersonId_idx"
    `);
    await queryRunner.query(`
      ALTER TABLE "SiteSettings"
        DROP COLUMN IF EXISTS "historyFounderPersonId"
    `);
  }
}
