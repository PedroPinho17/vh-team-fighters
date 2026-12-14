import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Album cover chosen in the backoffice: `GalleryAlbum.coverItemId` points to one of its photos.
 * Null (every existing album) keeps the current rule: the first photo is the cover. Deleting the
 * photo clears the choice (ON DELETE SET NULL).
 *
 * Only adds a nullable column and its foreign key: no existing row changes. down removes both.
 */
export class GalleryAlbumCover1770600000000 implements MigrationInterface {
  name = "GalleryAlbumCover1770600000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "GalleryAlbum" ADD COLUMN IF NOT EXISTS "coverItemId" TEXT NULL`);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "GalleryAlbum"
          ADD CONSTRAINT "GalleryAlbum_coverItemId_fkey"
          FOREIGN KEY ("coverItemId") REFERENCES "GalleryItem"("id")
          ON DELETE SET NULL ON UPDATE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "GalleryAlbum" DROP CONSTRAINT IF EXISTS "GalleryAlbum_coverItemId_fkey"`);
    await queryRunner.query(`ALTER TABLE "GalleryAlbum" DROP COLUMN IF EXISTS "coverItemId"`);
  }
}
