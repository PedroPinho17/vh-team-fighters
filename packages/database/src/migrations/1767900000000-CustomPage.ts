import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Custom CMS pages with a jsonb block list (heading / text / image / callout).
 * Richer block types in Prompt 10 reuse the same column — no further schema change.
 */
export class CustomPage1767900000000 implements MigrationInterface {
  name = "CustomPage1767900000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "CustomPage" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "slug" VARCHAR(120) NOT NULL,
        "status" VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
        "publishedAt" TIMESTAMPTZ,
        "title" VARCHAR(160) NOT NULL,
        "intro" TEXT,
        "seoTitle" VARCHAR(160),
        "seoDescription" VARCHAR(320),
        "blocks" JSONB NOT NULL DEFAULT '[]'::jsonb,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "CustomPage_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "CustomPage_slug_key" UNIQUE ("slug"),
        CONSTRAINT "CustomPage_status_check" CHECK ("status" IN ('DRAFT', 'PUBLISHED')),
        CONSTRAINT "CustomPage_blocks_array_check" CHECK (jsonb_typeof("blocks") = 'array')
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "CustomPage_status_updatedAt_idx" ON "CustomPage" ("status", "updatedAt" DESC)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "CustomPage_status_updatedAt_idx"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "CustomPage"`);
  }
}
