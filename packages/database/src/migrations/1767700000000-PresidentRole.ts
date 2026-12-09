import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Add PRESIDENT to UserRole. Only ADD VALUE here — do not reference the new value in
 * the same transaction (Postgres).
 *
 * migrate.ts uses runMigrations({ transaction: "each" }) for both migrate:dev and
 * migrate:deploy, so each migration commits before the next. We still set
 * transaction = false so ADD VALUE is not wrapped in a TypeORM transaction at all
 * (supported when migrationsTransactionMode is "each").
 *
 * The unique index is the next migration. Down leaves PRESIDENT in the type
 * (Postgres cannot remove enum values safely).
 */
export class PresidentRole1767700000000 implements MigrationInterface {
  name = "PresidentRole1767700000000";

  /** ADD VALUE must not run inside a TypeORM-managed transaction. */
  transaction = false as const;

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'PRESIDENT'`,
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Postgres cannot remove enum values safely; leave PRESIDENT in the UserRole type.
  }
}
