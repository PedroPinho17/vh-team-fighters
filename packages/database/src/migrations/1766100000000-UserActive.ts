import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Better Auth has no "banned" field: `user.active` lets a Super Admin deactivate an
 * account without deleting it (AdminGuard rejects inactive users). Additive and safe to
 * re-run; existing users stay active.
 */
export class UserActive1766100000000 implements MigrationInterface {
  name = "UserActive1766100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user"
        ADD COLUMN IF NOT EXISTS "active" BOOLEAN NOT NULL DEFAULT true
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user"
        DROP COLUMN IF EXISTS "active"
    `);
  }
}
