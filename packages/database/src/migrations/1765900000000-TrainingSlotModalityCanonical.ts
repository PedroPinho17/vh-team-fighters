import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Make TrainingSlot.modalityId the durable link to Modality.
 *
 * - Backfill null FKs when legacy text matches a catalogue name (case/trim insensitive).
 * - Align legacy text to Modality.name when the FK is already set but the text drifted.
 * - Unmatched free-text slots (e.g. "Sparring / Técnica") stay without FK and are
 *   reported only — unlike PaymentChargeMemberFk, this migration does not abort.
 *
 * The text column remains for short-term i18n / seed / admin free-text; drop later.
 */
export class TrainingSlotModalityCanonical1765900000000 implements MigrationInterface {
  name = "TrainingSlotModalityCanonical1765900000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Idempotent: only fills modalityId where still null.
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

    // When FK is set, catalogue name wins over a stale text column.
    await queryRunner.query(`
      UPDATE "TrainingSlot" AS ts
      SET "modality" = m."name"
      FROM "Modality" AS m
      WHERE ts."modalityId" = m."id"
        AND ts."modality" IS DISTINCT FROM m."name"
    `);

    const orphans = (await queryRunner.query(`
      SELECT ts.id, ts."modality"
      FROM "TrainingSlot" ts
      WHERE ts."modalityId" IS NULL
      ORDER BY ts.id
    `)) as Array<{ id: string; modality: string }>;

    if (orphans.length > 0) {
      const detail = orphans
        .slice(0, 50)
        .map((r) => `${r.id} (${r.modality})`)
        .join("; ");
      const more = orphans.length > 50 ? ` …and ${orphans.length - 50} more` : "";
      console.warn(
        `TrainingSlotModalityCanonical: ${orphans.length} slot(s) still without modalityId (free-text / unmatched): ${detail}${more}`,
      );
    }
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Data-only migration: cannot safely un-backfill without guessing prior text/FK state.
  }
}
