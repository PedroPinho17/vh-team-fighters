import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * At most one user may hold PRESIDENT.
 *
 * Relies on PresidentRole1767700000000 having already committed (migrate.ts uses
 * transaction: "each", and that migration sets transaction = false). No manual
 * COMMIT/BEGIN — unsupported and unnecessary with the current migrate path.
 *
 * Down: convert PRESIDENT → ADMIN, then drop the index.
 */
export class PresidentUnique1767710000000 implements MigrationInterface {
  name = "PresidentUnique1767710000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "User_role_president_unique" ON "user" ("role")
      WHERE role = 'PRESIDENT'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "user" SET role = 'ADMIN' WHERE role = 'PRESIDENT'
    `);
    await queryRunner.query(`DROP INDEX IF EXISTS "User_role_president_unique"`);
  }
}
