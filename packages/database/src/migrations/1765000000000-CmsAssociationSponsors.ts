import type { MigrationInterface, QueryRunner } from "typeorm";

/** Phase 1A: CMS site content, association posts, sponsors, modalities, FAQ. */
export class CmsAssociationSponsors1765000000000 implements MigrationInterface {
  name = "CmsAssociationSponsors1765000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "AssociationPostCategory" AS ENUM ('NOITE_TEMATICA', 'EMENTA', 'ATIVIDADE')`,
    );
    await queryRunner.query(
      `CREATE TYPE "SponsorTier" AS ENUM ('OURO', 'PRATA', 'BRONZE')`,
    );

    await queryRunner.query(`
      CREATE TABLE "SiteSettings" (
        "id" TEXT NOT NULL,
        "clubName" TEXT NOT NULL,
        "footerSlogan" TEXT,
        "defaultSeoTitle" TEXT,
        "defaultSeoDescription" TEXT,
        "navigationLinks" JSONB NOT NULL DEFAULT '[]'::jsonb,
        "associationHours" TEXT,
        "associationAddress" TEXT,
        "associationInstagram" TEXT,
        "associationWhatsapp" TEXT,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "SiteSettings_pkey" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "PageContent" (
        "id" TEXT NOT NULL,
        "key" TEXT NOT NULL,
        "title" TEXT NOT NULL,
        "intro" TEXT,
        "bodyMarkdown" TEXT,
        "seoTitle" TEXT,
        "seoDescription" TEXT,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "PageContent_pkey" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "PageContent_key_key" ON "PageContent"("key")`,
    );

    await queryRunner.query(`
      CREATE TABLE "Modality" (
        "id" TEXT NOT NULL,
        "slug" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "shortDescription" TEXT,
        "description" TEXT,
        "imageUrl" TEXT,
        "order" INTEGER NOT NULL DEFAULT 0,
        "published" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "Modality_pkey" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "Modality_slug_key" ON "Modality"("slug")`,
    );

    await queryRunner.query(`
      CREATE TABLE "FaqItem" (
        "id" TEXT NOT NULL,
        "question" TEXT NOT NULL,
        "answer" TEXT NOT NULL,
        "category" TEXT,
        "order" INTEGER NOT NULL DEFAULT 0,
        "published" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "FaqItem_pkey" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "FaqItem_published_order_idx" ON "FaqItem"("published", "order")`,
    );

    await queryRunner.query(`
      CREATE TABLE "AssociationPost" (
        "id" TEXT NOT NULL,
        "title" TEXT NOT NULL,
        "category" "AssociationPostCategory" NOT NULL,
        "eventDate" TIMESTAMP(3),
        "eventTimeLabel" TEXT,
        "description" TEXT,
        "imageUrl" TEXT,
        "whatsappReservationEnabled" BOOLEAN NOT NULL DEFAULT false,
        "published" BOOLEAN NOT NULL DEFAULT true,
        "order" INTEGER NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "AssociationPost_pkey" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "AssociationPost_published_order_idx" ON "AssociationPost"("published", "order")`,
    );
    await queryRunner.query(
      `CREATE INDEX "AssociationPost_category_published_idx" ON "AssociationPost"("category", "published")`,
    );

    await queryRunner.query(`
      CREATE TABLE "Sponsor" (
        "id" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "logoUrl" TEXT NOT NULL,
        "websiteUrl" TEXT,
        "tier" "SponsorTier" NOT NULL,
        "order" INTEGER NOT NULL DEFAULT 0,
        "active" BOOLEAN NOT NULL DEFAULT true,
        "amountCents" INTEGER,
        "counterpartNotes" TEXT,
        "startsAt" TIMESTAMP(3),
        "endsAt" TIMESTAMP(3),
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "Sponsor_pkey" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "Sponsor_active_order_idx" ON "Sponsor"("active", "order")`,
    );
    await queryRunner.query(
      `CREATE INDEX "Sponsor_tier_active_idx" ON "Sponsor"("tier", "active")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "Sponsor"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "AssociationPost"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "FaqItem"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "Modality"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "PageContent"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "SiteSettings"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "SponsorTier"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "AssociationPostCategory"`);
  }
}
