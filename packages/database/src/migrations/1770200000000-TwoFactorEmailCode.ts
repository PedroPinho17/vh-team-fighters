import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * «Código de acesso por email» — the email that carries the second-factor code
 * (Better Auth `twoFactor` OTP). Required email: it cannot be switched off, so the
 * optional CHECK stays as it is. ADD VALUE must not run inside a transaction.
 */
export class TwoFactorEmailCode1770200000000 implements MigrationInterface {
  name = "TwoFactorEmailCode1770200000000";

  transaction = false as const;

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "EmailTemplateKey" ADD VALUE IF NOT EXISTS 'two_factor_code'`,
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Postgres cannot remove enum values safely; a stored template row would block it anyway.
  }
}
