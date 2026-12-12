import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Second factor for the backoffice (Better Auth `twoFactor` plugin: TOTP + backup codes).
 * - `user.twoFactorEnabled`: set by the plugin once a TOTP code was verified.
 * - `twoFactor`: one row per user; `secret` and `backupCodes` are encrypted by Better Auth
 *   with the auth secret (never readable in plain text from the database).
 * - `session.authMethod`: how the session was opened (password / second-factor / passkey),
 *   stamped by the API; null for sessions older than this migration (treated as password).
 */
export class TwoFactor1769900000000 implements MigrationInterface {
  name = "TwoFactor1769900000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "twoFactorEnabled" BOOLEAN NOT NULL DEFAULT false`,
    );
    await queryRunner.query(`ALTER TABLE "session" ADD COLUMN IF NOT EXISTS "authMethod" TEXT`);
    await queryRunner.query(`
      ALTER TABLE "session" ADD CONSTRAINT "session_authMethod_check"
      CHECK ("authMethod" IS NULL OR "authMethod" IN ('password', 'second-factor', 'passkey'))
    `);
    await queryRunner.query(`
      CREATE TABLE "twoFactor" (
        "id" TEXT NOT NULL,
        "secret" TEXT NOT NULL,
        "backupCodes" TEXT NOT NULL,
        "userId" TEXT NOT NULL,
        "verified" BOOLEAN NOT NULL DEFAULT true,
        "failedVerificationCount" INTEGER NOT NULL DEFAULT 0,
        "lockedUntil" TIMESTAMP(3),
        CONSTRAINT "twoFactor_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "twoFactor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id")
          ON DELETE CASCADE ON UPDATE CASCADE
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "twoFactor_userId_key" ON "twoFactor"("userId")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "twoFactor"`);
    await queryRunner.query(`ALTER TABLE "session" DROP CONSTRAINT IF EXISTS "session_authMethod_check"`);
    await queryRunner.query(`ALTER TABLE "session" DROP COLUMN IF EXISTS "authMethod"`);
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN IF EXISTS "twoFactorEnabled"`);
  }
}
