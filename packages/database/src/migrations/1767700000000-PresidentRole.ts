import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Add PRESIDENT to UserRole. Only ADD VALUE here — do not reference the new value in
 * the same transaction (Postgres). The unique index is the next migration and uses a
 * text comparison so it is safe under runMigrations({ transaction: "all" }).
 * Down leaves PRESIDENT in the type (Postgres cannot remove enum values safely).
 */
export class PresidentRole1767700000000 implements MigrationInterface {
  name = "PresidentRole1767700000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'PRESIDENT'`,
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Postgres cannot remove enum values safely; leave PRESIDENT in the UserRole type.
  }
}
