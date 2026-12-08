import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Old slugs of modalities and news posts: when an admin changes a slug the previous one is
 * kept here, so /modalidades/<old> and /noticias/<old> redirect permanently to the new
 * address. Schema only: no content is changed.
 */
export class SlugRedirects1766800000000 implements MigrationInterface {
  name = "SlugRedirects1766800000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "SlugRedirect" (
        "id" TEXT NOT NULL,
        "oldSlug" TEXT NOT NULL,
        "modalityId" TEXT,
        "postId" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "SlugRedirect_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "SlugRedirect_one_target_check" CHECK (num_nonnulls("modalityId", "postId") = 1),
        CONSTRAINT "SlugRedirect_modalityId_fkey" FOREIGN KEY ("modalityId")
          REFERENCES "Modality"("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "SlugRedirect_postId_fkey" FOREIGN KEY ("postId")
          REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "SlugRedirect_modality_oldSlug_key" ON "SlugRedirect" ("oldSlug") WHERE "modalityId" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "SlugRedirect_post_oldSlug_key" ON "SlugRedirect" ("oldSlug") WHERE "postId" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "SlugRedirect"`);
  }
}
