import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * At most one user may hold PRESIDENT.
 * When migrations run in one transaction (transaction: "all"), commit first so the
 * PRESIDENT enum value from PresidentRole1767700000000 is visible, then create the index.
 * Down: convert PRESIDENT → ADMIN, then drop the index.
 */
export class PresidentUnique1767710000000 implements MigrationInterface {
  name = "PresidentUnique1767710000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const wasActive = queryRunner.isTransactionActive;
    if (wasActive) {
      await queryRunner.commitTransaction();
    }
    try {
      await queryRunner.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS "User_role_president_unique" ON "user" ("role")
        WHERE role = 'PRESIDENT'
      `);
    } finally {
      if (wasActive && !queryRunner.isTransactionActive) {
        await queryRunner.startTransaction();
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "user" SET role = 'ADMIN' WHERE role = 'PRESIDENT'
    `);
    await queryRunner.query(`DROP INDEX IF EXISTS "User_role_president_unique"`);
  }
}
