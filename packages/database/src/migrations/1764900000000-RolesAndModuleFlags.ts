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

    // Defaults as a frozen snapshot (do not import MODULE_FLAG_DEFAULTS: migrations must not
    // change when app constants do). ON CONFLICT keeps flags already toggled by a Super Admin.
    await queryRunner.query(`
      INSERT INTO "ModuleFlag" ("key", "enabled") VALUES
        ('payments', false),
        ('membership', false),
        ('email_reminders', false),
        ('public_chat', false),
        ('admin_assistant', false),
        ('enrollments', true),
        ('events', true),
        ('news', true),
        ('gallery', true),
        ('faq', false),
        ('association', false),
        ('sponsors', false)
      ON CONFLICT ("key") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "ModuleFlag"`);
    // Postgres cannot remove enum values safely; leave SUPER_ADMIN in place.
  }
}
