import type { MigrationInterface, QueryRunner } from "typeorm";

/** Phase 6B: PostgreSQL cache so DeepL is not called twice for the same public text. */
export class TranslationCache1765300000000 implements MigrationInterface {
  name = "TranslationCache1765300000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "TranslationCache" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "sourceHash" VARCHAR(64) NOT NULL,
        "sourceLang" VARCHAR(10) NOT NULL DEFAULT 'pt',
        "targetLang" VARCHAR(10) NOT NULL,
        "sourceText" TEXT NOT NULL,
        "translatedText" TEXT NOT NULL,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "TranslationCache_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "TranslationCache_sourceHash_targetLang_key" UNIQUE ("sourceHash", "targetLang")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "TranslationCache"`);
  }
}
