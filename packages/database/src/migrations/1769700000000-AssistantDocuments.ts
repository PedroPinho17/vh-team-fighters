import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * «Documentos do assistente»: PDFs the assistants can search, one row per page with a
 * Portuguese full-text index (`to_tsvector('portuguese', content)`, GIN). No vectors yet.
 */
export class AssistantDocuments1769700000000 implements MigrationInterface {
  name = "AssistantDocuments1769700000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "AssistantDocument" (
        "id" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "visibility" VARCHAR(10) NOT NULL,
        "storageKey" TEXT NOT NULL,
        "fileName" TEXT NOT NULL,
        "sizeBytes" INTEGER NOT NULL,
        "pageCount" INTEGER NOT NULL,
        "textPages" INTEGER NOT NULL DEFAULT 0,
        "uploadedByUserId" TEXT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "AssistantDocument_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "AssistantDocument_visibility_check" CHECK ("visibility" IN ('PUBLIC', 'INTERNAL')),
        CONSTRAINT "AssistantDocument_name_not_blank" CHECK (btrim("name") <> ''),
        CONSTRAINT "AssistantDocument_size_check" CHECK ("sizeBytes" > 0),
        CONSTRAINT "AssistantDocument_pages_check" CHECK ("pageCount" > 0 AND "textPages" >= 0 AND "textPages" <= "pageCount")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "AssistantDocument_storageKey_key" ON "AssistantDocument" ("storageKey")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "AssistantDocument_visibility_idx" ON "AssistantDocument" ("visibility")`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "AssistantDocumentPage" (
        "id" TEXT NOT NULL,
        "documentId" TEXT NOT NULL,
        "pageNumber" INTEGER NOT NULL,
        "content" TEXT NOT NULL,
        "search" tsvector GENERATED ALWAYS AS (to_tsvector('portuguese'::regconfig, "content")) STORED,
        CONSTRAINT "AssistantDocumentPage_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "AssistantDocumentPage_page_check" CHECK ("pageNumber" > 0),
        CONSTRAINT "AssistantDocumentPage_documentId_fkey" FOREIGN KEY ("documentId")
          REFERENCES "AssistantDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "AssistantDocumentPage_document_page_key" ON "AssistantDocumentPage" ("documentId", "pageNumber")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "AssistantDocumentPage_search_idx" ON "AssistantDocumentPage" USING GIN ("search")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "AssistantDocumentPage"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "AssistantDocument"`);
  }
}
