import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Better Auth ≥1.7 identifies a user's email/password account by
 * `providerId = 'credential' AND accountId = userId` (sign-in, change and reset
 * password). Accounts created by the old Prisma/TypeORM seed used the email as
 * `accountId`, which 1.7 rejects with INVALID_EMAIL_OR_PASSWORD.
 *
 * Better Auth 1.6 only checked `providerId`, so this is safe for both versions.
 */
export class CredentialAccountIdIsUserId1764800000000 implements MigrationInterface {
  name = "CredentialAccountIdIsUserId1764800000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "account" SET "accountId" = "userId"
       WHERE "providerId" = 'credential' AND "accountId" <> "userId"`,
    );
  }

  public async down(): Promise<void> {
    // Intentionally irreversible: the previous accountId (email) is not needed by
    // any Better Auth version, and restoring it would lock users out on ≥1.7.
  }
}
