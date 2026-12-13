import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Recorded consent to publish (RGPD), with the date and who gave it.
 * - `Member.publicationConsent*`: needed to show an athlete's graduations on the public
 *   site. `publicationConsentRole` is `SELF` (the athlete) or `GUARDIAN` (encarregado de
 *   educação, required for minors). Existing athletes start without consent, so graduations
 *   marked public stay hidden until the club records it (no consent was ever stored).
 * - `Person.publicationConsentAt/By/Role`: the profile already had `publicationConsent`;
 *   rows that have it get `publicationConsentAt` = `updatedAt` and no author (legacy: the
 *   club ticked the box before the author was recorded).
 * - `Member.anonymisedAt`: set when the athlete was anonymised (RGPD art. 17); the row and
 *   its financial history stay, without personal data.
 */
export class PublicationConsent1770000000000 implements MigrationInterface {
  name = "PublicationConsent1770000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "Member"
        ADD COLUMN IF NOT EXISTS "publicationConsentAt" TIMESTAMP(3),
        ADD COLUMN IF NOT EXISTS "publicationConsentBy" VARCHAR(200),
        ADD COLUMN IF NOT EXISTS "publicationConsentRole" VARCHAR(20),
        ADD COLUMN IF NOT EXISTS "anonymisedAt" TIMESTAMP(3)
    `);
    await queryRunner.query(`
      ALTER TABLE "Member" ADD CONSTRAINT "Member_publicationConsentRole_check"
      CHECK ("publicationConsentRole" IS NULL OR "publicationConsentRole" IN ('SELF', 'GUARDIAN'))
    `);
    await queryRunner.query(`
      ALTER TABLE "Member" ADD CONSTRAINT "Member_publicationConsent_check"
      CHECK (
        ("publicationConsentAt" IS NULL AND "publicationConsentBy" IS NULL AND "publicationConsentRole" IS NULL)
        OR ("publicationConsentAt" IS NOT NULL AND "publicationConsentBy" IS NOT NULL AND "publicationConsentRole" IS NOT NULL)
      )
    `);

    await queryRunner.query(`
      ALTER TABLE "Person"
        ADD COLUMN IF NOT EXISTS "publicationConsentAt" TIMESTAMP(3),
        ADD COLUMN IF NOT EXISTS "publicationConsentBy" VARCHAR(200),
        ADD COLUMN IF NOT EXISTS "publicationConsentRole" VARCHAR(20)
    `);
    await queryRunner.query(`
      UPDATE "Person" SET "publicationConsentAt" = "updatedAt"
      WHERE "publicationConsent" = true AND "publicationConsentAt" IS NULL
    `);
    await queryRunner.query(`
      UPDATE "Person"
      SET "publicationConsentAt" = NULL, "publicationConsentBy" = NULL, "publicationConsentRole" = NULL
      WHERE "publicationConsent" = false
    `);
    await queryRunner.query(`
      ALTER TABLE "Person" ADD CONSTRAINT "Person_publicationConsentRole_check"
      CHECK ("publicationConsentRole" IS NULL OR "publicationConsentRole" IN ('SELF', 'GUARDIAN'))
    `);
    await queryRunner.query(`
      ALTER TABLE "Person" ADD CONSTRAINT "Person_publicationConsent_check"
      CHECK (
        ("publicationConsent" = false AND "publicationConsentAt" IS NULL
          AND "publicationConsentBy" IS NULL AND "publicationConsentRole" IS NULL)
        OR ("publicationConsent" = true AND "publicationConsentAt" IS NOT NULL)
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "Person" DROP CONSTRAINT IF EXISTS "Person_publicationConsent_check"`);
    await queryRunner.query(`ALTER TABLE "Person" DROP CONSTRAINT IF EXISTS "Person_publicationConsentRole_check"`);
    await queryRunner.query(`
      ALTER TABLE "Person"
        DROP COLUMN IF EXISTS "publicationConsentRole",
        DROP COLUMN IF EXISTS "publicationConsentBy",
        DROP COLUMN IF EXISTS "publicationConsentAt"
    `);
    await queryRunner.query(`ALTER TABLE "Member" DROP CONSTRAINT IF EXISTS "Member_publicationConsent_check"`);
    await queryRunner.query(`ALTER TABLE "Member" DROP CONSTRAINT IF EXISTS "Member_publicationConsentRole_check"`);
    await queryRunner.query(`
      ALTER TABLE "Member"
        DROP COLUMN IF EXISTS "anonymisedAt",
        DROP COLUMN IF EXISTS "publicationConsentRole",
        DROP COLUMN IF EXISTS "publicationConsentBy",
        DROP COLUMN IF EXISTS "publicationConsentAt"
    `);
  }
}
