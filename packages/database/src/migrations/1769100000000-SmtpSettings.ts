import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Singleton SMTP settings for Super Admin (Email de envio).
 * Password stored as AES-256-GCM ciphertext + iv + auth tag (all null or all set).
 * Missing row → API falls back to SMTP_* env vars.
 */
export class SmtpSettings1769100000000 implements MigrationInterface {
  name = "SmtpSettings1769100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "SmtpSettings" (
        "id" VARCHAR(20) NOT NULL DEFAULT 'club',
        "enabled" BOOLEAN NOT NULL DEFAULT false,
        "host" TEXT NULL,
        "port" INTEGER NULL,
        "secure" BOOLEAN NOT NULL DEFAULT false,
        "username" TEXT NULL,
        "passwordCiphertext" TEXT NULL,
        "passwordIv" TEXT NULL,
        "passwordAuthTag" TEXT NULL,
        "fromName" TEXT NULL,
        "fromAddress" TEXT NULL,
        "updatedByUserId" TEXT NULL,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "SmtpSettings_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "SmtpSettings_single_row_check" CHECK ("id" = 'club'),
        CONSTRAINT "SmtpSettings_port_check" CHECK (
          "port" IS NULL OR ("port" >= 1 AND "port" <= 65535)
        ),
        CONSTRAINT "SmtpSettings_password_parts_check" CHECK (
          (
            "passwordCiphertext" IS NULL
            AND "passwordIv" IS NULL
            AND "passwordAuthTag" IS NULL
          )
          OR (
            "passwordCiphertext" IS NOT NULL
            AND "passwordIv" IS NOT NULL
            AND "passwordAuthTag" IS NOT NULL
          )
        )
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "SmtpSettings"
        ADD CONSTRAINT "SmtpSettings_updatedByUserId_fkey"
        FOREIGN KEY ("updatedByUserId") REFERENCES "user"("id")
        ON DELETE SET NULL ON UPDATE CASCADE
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "SmtpSettings"`);
  }
}
