import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Part E: editable per-locale CMS translations. Portuguese stays on each entity;
 * ContentTranslation holds the en / es / fr text, either a DeepL suggestion or a manual override.
 */
export class ContentTranslations1765600000000 implements MigrationInterface {
  name = "ContentTranslations1765600000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "ContentTranslation" (
        "id" TEXT NOT NULL,
        "entityType" VARCHAR(40) NOT NULL,
        "entityId" VARCHAR(128) NOT NULL,
        "field" VARCHAR(60) NOT NULL,
        "locale" VARCHAR(5) NOT NULL,
        "value" TEXT NOT NULL,
        "source" VARCHAR(10) NOT NULL DEFAULT 'deepl',
        "sourceHash" VARCHAR(64) NOT NULL,
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedBy" VARCHAR(64) NULL,
        CONSTRAINT "ContentTranslation_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "ContentTranslation_entity_field_locale_key" UNIQUE ("entityType", "entityId", "field", "locale"),
        CONSTRAINT "ContentTranslation_source_check" CHECK ("source" IN ('deepl', 'manual')),
        CONSTRAINT "ContentTranslation_locale_check" CHECK ("locale" IN ('en', 'es', 'fr'))
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "ContentTranslation_entityType_entityId_idx" ON "ContentTranslation" ("entityType", "entityId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "ContentTranslation_entityType_entityId_idx"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ContentTranslation"`);
  }
}
