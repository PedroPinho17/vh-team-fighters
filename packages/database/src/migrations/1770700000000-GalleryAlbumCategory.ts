import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Album category (pill above the album title on the site): `GalleryAlbum.category` TEXT NULL with
 * a CHECK on the fixed list of `@vh/shared` GALLERY_ALBUM_CATEGORIES. Existing albums stay null
 * (no pill).
 *
 * Only adds a nullable column and its CHECK: no existing row changes. down removes both.
 */
export class GalleryAlbumCategory1770700000000 implements MigrationInterface {
  name = "GalleryAlbumCategory1770700000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "GalleryAlbum" ADD COLUMN IF NOT EXISTS "category" TEXT NULL`);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "GalleryAlbum"
          ADD CONSTRAINT "GalleryAlbum_category_check"
          CHECK ("category" IS NULL OR "category" IN ('TRAINING', 'COMPETITION', 'GRADUATION', 'EVENT', 'OTHER'));
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "GalleryAlbum" DROP CONSTRAINT IF EXISTS "GalleryAlbum_category_check"`);
    await queryRunner.query(`ALTER TABLE "GalleryAlbum" DROP COLUMN IF EXISTS "category"`);
  }
}
