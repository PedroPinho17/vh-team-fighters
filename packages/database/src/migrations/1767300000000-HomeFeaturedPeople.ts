import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Coaches and fighters on the homepage (the existing Person entity; never derived from
 * Member records):
 * - "featuredOnHome": «Mostrar na página inicial», at most 3 per role, ordered by "sortOrder".
 * - "publicationConsent": «Autorização para publicação» (RGPD). Public endpoints and the menu
 *   only show people that are published AND have it. Existing rows start without it, on
 *   purpose: consent is not assumed for anyone; the backoffice confirms it per person.
 * - "modalityId": main modality shown on the card (optional; SET NULL when the modality goes).
 *
 * down: drops the index, the foreign key and the three columns.
 */
export class HomeFeaturedPeople1767300000000 implements MigrationInterface {
  name = "HomeFeaturedPeople1767300000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "Person"
        ADD COLUMN IF NOT EXISTS "featuredOnHome" BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "publicationConsent" BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "modalityId" TEXT NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "Person"
        ADD CONSTRAINT "Person_modalityId_fkey"
        FOREIGN KEY ("modalityId") REFERENCES "Modality"("id")
        ON DELETE SET NULL ON UPDATE CASCADE
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "Person_modalityId_idx" ON "Person" ("modalityId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "Person_modalityId_idx"`);
    await queryRunner.query(
      `ALTER TABLE "Person" DROP CONSTRAINT IF EXISTS "Person_modalityId_fkey"`,
    );
    await queryRunner.query(`
      ALTER TABLE "Person"
        DROP COLUMN IF EXISTS "modalityId",
        DROP COLUMN IF EXISTS "publicationConsent",
        DROP COLUMN IF EXISTS "featuredOnHome"
    `);
  }
}
