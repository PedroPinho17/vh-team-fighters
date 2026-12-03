import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Phase 0 Step 2: SUPER_ADMIN role + ModuleFlag feature toggles.
 * Postgres forbids using a newly added enum value in the same transaction as ADD VALUE
 * when setting defaults that reference it — we only ADD VALUE here; seed promotes users.
 */
export class RolesAndModuleFlags1764900000000 implements MigrationInterface {
  name = "RolesAndModuleFlags1764900000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'SUPER_ADMIN'`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ModuleFlag" (
        "key" TEXT NOT NULL,
        "enabled" BOOLEAN NOT NULL DEFAULT false,
        "updatedBy" TEXT,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "ModuleFlag_pkey" PRIMARY KEY ("key")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "ModuleFlag"`);
    // Postgres cannot remove enum values safely; leave SUPER_ADMIN in place.
  }
}
