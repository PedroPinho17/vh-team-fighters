import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Career milestones: the manual order (`sortOrder`) now decides the display order, with year
 * and creation time only as tie-breakers. Until now the lists were sorted by year first, so
 * the stored `sortOrder` values (often all equal or global counters) never reflected what the
 * admin saw. This renumbers each person's milestones 0..n-1 following the order they were
 * shown until now (year newest first, then sortOrder, then creation), so nothing moves on
 * screen and the first manual reorder starts from the current order.
 *
 * The `down` keeps the new numbering: the old order cannot be recovered and the previous
 * code sorted by year first anyway.
 */
export class PersonMilestoneOrder1769500000000 implements MigrationInterface {
  name = "PersonMilestoneOrder1769500000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "PersonMilestone" AS m
      SET "sortOrder" = ranked."position"
      FROM (
        SELECT "id",
               (ROW_NUMBER() OVER (
                 PARTITION BY "personId"
                 ORDER BY "year" DESC, "sortOrder" ASC, "createdAt" ASC, "id" ASC
               ) - 1)::integer AS "position"
        FROM "PersonMilestone"
      ) AS ranked
      WHERE m."id" = ranked."id" AND m."sortOrder" IS DISTINCT FROM ranked."position"
    `);
  }

  public async down(): Promise<void> {
    // Intentionally empty: the previous order is not recoverable and the numbering stays valid.
  }
}