import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Digital menu of the association bar (/associacao/ementa), its own module «association_menu»
 * (off by default, independent of «association»):
 *   - "AssociationMenuCategory": name, subtitle, unique slug, compact rows, order
 *   - "AssociationMenuItem": dish in a category (CASCADE), price in cents (>= 0), optional
 *     photo, available (false = «Esgotado»), featured, order
 *   - the module flag row
 *
 * Additive only. down drops the two tables and the flag row.
 */
export class AssociationMenu1771000000000 implements MigrationInterface {
  name = "AssociationMenu1771000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "AssociationMenuCategory" (
        "id" TEXT NOT NULL,
        "name" VARCHAR(80) NOT NULL,
        "subtitle" VARCHAR(160) NULL,
        "slug" VARCHAR(80) NOT NULL,
        "compact" BOOLEAN NOT NULL DEFAULT false,
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "AssociationMenuCategory_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "AssociationMenuCategory_name_not_blank" CHECK (btrim("name") <> '')
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "AssociationMenuCategory_slug_key"
        ON "AssociationMenuCategory" ("slug")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "AssociationMenuCategory_sortOrder_idx"
        ON "AssociationMenuCategory" ("sortOrder")
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "AssociationMenuItem" (
        "id" TEXT NOT NULL,
        "categoryId" TEXT NOT NULL,
        "name" VARCHAR(140) NOT NULL,
        "description" TEXT NULL,
        "priceCents" INTEGER NOT NULL,
        "imageUrl" TEXT NULL,
        "available" BOOLEAN NOT NULL DEFAULT true,
        "featured" BOOLEAN NOT NULL DEFAULT false,
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "AssociationMenuItem_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "AssociationMenuItem_priceCents_check" CHECK ("priceCents" >= 0),
        CONSTRAINT "AssociationMenuItem_name_not_blank" CHECK (btrim("name") <> ''),
        CONSTRAINT "AssociationMenuItem_categoryId_fkey" FOREIGN KEY ("categoryId")
          REFERENCES "AssociationMenuCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "AssociationMenuItem_categoryId_sortOrder_idx"
        ON "AssociationMenuItem" ("categoryId", "sortOrder")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "AssociationMenuItem_available_idx"
        ON "AssociationMenuItem" ("available")
    `);
    await queryRunner.query(`
      INSERT INTO "ModuleFlag" ("key", "enabled", "updatedAt")
      VALUES ('association_menu', false, CURRENT_TIMESTAMP)
      ON CONFLICT ("key") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "ModuleFlag" WHERE "key" = 'association_menu'`);
    await queryRunner.query(`DROP TABLE IF EXISTS "AssociationMenuItem"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "AssociationMenuCategory"`);
  }
}
