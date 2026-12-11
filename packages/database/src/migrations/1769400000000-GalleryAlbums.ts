import { createId } from "@paralleldrive/cuid2";
import type { MigrationInterface, QueryRunner } from "typeorm";
import { groupLegacyAlbums } from "../gallery-album-slug";

/**
 * Gallery albums become their own table so album names can be translated by id
 * (`gallery_album.name`) and renamed without losing the translations.
 *
 * Backfill: the old free-text `GalleryItem.album` values are grouped ignoring case and spaces;
 * each group becomes one album named after its most used spelling, with a unique slug and
 * A–Z order. Every photo is linked to its album, then the old column is dropped.
 * Photos without an album stay without one.
 */
export class GalleryAlbums1769400000000 implements MigrationInterface {
  name = "GalleryAlbums1769400000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "GalleryAlbum" (
        "id" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "slug" TEXT NOT NULL,
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "GalleryAlbum_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "GalleryAlbum_name_not_blank" CHECK (btrim("name") <> '')
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "GalleryAlbum_slug_key" ON "GalleryAlbum" ("slug")
    `);
    await queryRunner.query(`
      ALTER TABLE "GalleryItem" ADD COLUMN IF NOT EXISTS "albumId" TEXT NULL
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "GalleryItem_albumId_idx" ON "GalleryItem" ("albumId")
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "GalleryItem"
          ADD CONSTRAINT "GalleryItem_albumId_fkey"
          FOREIGN KEY ("albumId") REFERENCES "GalleryAlbum"("id")
          ON DELETE SET NULL ON UPDATE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$
    `);

    const legacyColumn = (await queryRunner.query(`
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'GalleryItem'
        AND column_name = 'album'
    `)) as unknown[];
    if (legacyColumn.length === 0) return;

    const rows = (await queryRunner.query(`
      SELECT "album", COUNT(*)::int AS "count"
      FROM "GalleryItem"
      WHERE "album" IS NOT NULL AND btrim("album") <> ''
      GROUP BY "album"
    `)) as Array<{ album: string; count: number }>;

    for (const group of groupLegacyAlbums(rows)) {
      const id = createId();
      await queryRunner.query(
        `INSERT INTO "GalleryAlbum" ("id", "name", "slug", "sortOrder") VALUES ($1, $2, $3, $4)`,
        [id, group.name, group.slug, group.sortOrder],
      );
      await queryRunner.query(
        `UPDATE "GalleryItem" SET "albumId" = $1 WHERE "album" = ANY($2::text[])`,
        [id, group.variants],
      );
    }

    await queryRunner.query(`ALTER TABLE "GalleryItem" DROP COLUMN IF EXISTS "album"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "GalleryItem" ADD COLUMN IF NOT EXISTS "album" TEXT NULL
    `);
    await queryRunner.query(`
      UPDATE "GalleryItem" AS g
      SET "album" = a."name"
      FROM "GalleryAlbum" AS a
      WHERE g."albumId" = a."id"
    `);
    await queryRunner.query(`
      ALTER TABLE "GalleryItem" DROP CONSTRAINT IF EXISTS "GalleryItem_albumId_fkey"
    `);
    await queryRunner.query(`DROP INDEX IF EXISTS "GalleryItem_albumId_idx"`);
    await queryRunner.query(`ALTER TABLE "GalleryItem" DROP COLUMN IF EXISTS "albumId"`);
    await queryRunner.query(`DELETE FROM "ContentTranslation" WHERE "entityType" = 'gallery_album'`);
    await queryRunner.query(`DROP TABLE IF EXISTS "GalleryAlbum"`);
  }
}
