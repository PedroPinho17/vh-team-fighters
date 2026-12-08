import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * «Emails»: the club's email look (EmailLayout, one row) and the emails that were edited
 * (EmailTemplate, one row per customised email). No rows are created: until something is
 * saved, every email uses the defaults in code, with today's wording.
 */
export class EmailTemplates1767000000000 implements MigrationInterface {
  name = "EmailTemplates1767000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "EmailTemplateKey" AS ENUM ('payment_receipt', 'payment_receipt_grouped', 'payment_before_due', 'payment_overdue', 'enrollment_received', 'password_reset', 'account_created', 'account_password_reset', 'notification')`,
    );
    await queryRunner.query(`
      CREATE TABLE "EmailLayout" (
        "id" VARCHAR(20) NOT NULL DEFAULT 'club',
        "logoKey" TEXT,
        "headerImageKey" TEXT,
        "primaryColor" VARCHAR(7) NOT NULL,
        "footerText" TEXT,
        "instagramUrl" TEXT,
        "facebookUrl" TEXT,
        "websiteUrl" TEXT,
        "whatsappNumber" VARCHAR(20),
        "legalNote" TEXT,
        "updatedByUserId" TEXT,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "EmailLayout_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "EmailLayout_single_row_check" CHECK ("id" = 'club'),
        CONSTRAINT "EmailLayout_primaryColor_check" CHECK ("primaryColor" ~ '^#[0-9a-f]{6}$'),
        CONSTRAINT "EmailLayout_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId")
          REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "EmailTemplate" (
        "key" "EmailTemplateKey" NOT NULL,
        "subject" VARCHAR(200) NOT NULL,
        "preheader" VARCHAR(200) NOT NULL DEFAULT '',
        "blocks" JSONB NOT NULL,
        "signature" TEXT NOT NULL DEFAULT '',
        "enabled" BOOLEAN NOT NULL DEFAULT true,
        "updatedByUserId" TEXT,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "EmailTemplate_pkey" PRIMARY KEY ("key"),
        CONSTRAINT "EmailTemplate_blocks_array_check" CHECK (jsonb_typeof("blocks") = 'array'),
        CONSTRAINT "EmailTemplate_enabled_optional_check" CHECK ("enabled" OR "key" IN ('payment_receipt', 'payment_receipt_grouped', 'payment_before_due', 'payment_overdue')),
        CONSTRAINT "EmailTemplate_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId")
          REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "EmailTemplate"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "EmailLayout"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "EmailTemplateKey"`);
  }
}
