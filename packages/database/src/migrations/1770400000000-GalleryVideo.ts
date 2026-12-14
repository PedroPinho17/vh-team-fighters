import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Gallery videos: `GalleryItem.videoKey` (mp4/webm in `gallery/`). A video item keeps
 * `imageKey` as its cover image, so every existing reader of the gallery keeps working.
 *
 * Only adds a nullable column: no existing row changes. down removes it (video items become
 * plain photos of their cover).
 */
export class GalleryVideo1770400000000 implements MigrationInterface {
  name = "GalleryVideo1770400000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "GalleryItem" ADD COLUMN IF NOT EXISTS "videoKey" TEXT`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "GalleryItem" DROP COLUMN IF EXISTS "videoKey"`);
  }
}
