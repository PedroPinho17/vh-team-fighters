import type { MigrationInterface, QueryRunner } from "typeorm";

/** Tables created by the former Prisma schema (all have an "updatedAt" column). */
export const PRISMA_TABLES = [
  "user",
  "session",
  "account",
  "verification",
  "SiteHome",
  "Person",
  "TrainingSlot",
  "Event",
  "Post",
  "GalleryItem",
  "ContactSettings",
  "Enrollment",
] as const;

/**
 * Consolidated schema matching the former Prisma end-state (auth + CMS).
 *
 * - Greenfield DB: creates every type, table, index and foreign key.
 * - Existing Prisma DB (tables already present): baselines instead of creating.
 *   Prisma's `@updatedAt` columns have no DB default, while TypeORM inserts
 *   `DEFAULT` for `@UpdateDateColumn`, so the baseline adds that default.
 *   TypeORM then records this migration as applied.
 */
export class InitialSchema1764750000000 implements MigrationInterface {
  name = "InitialSchema1764750000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const [{ present }] = (await queryRunner.query(
      `SELECT to_regclass('public."user"') IS NOT NULL AS present`,
    )) as Array<{ present: boolean }>;

    if (present) {
      for (const table of PRISMA_TABLES) {
        await queryRunner.query(
          `ALTER TABLE "${table}" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP`,
        );
      }
      return;
    }

    await queryRunner.query(
      `CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'EDITOR', 'NONE')`,
    );
    await queryRunner.query(
      `CREATE TYPE "PersonRole" AS ENUM ('FIGHTER', 'COACH')`,
    );
    await queryRunner.query(
      `CREATE TYPE "WeekDay" AS ENUM ('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY')`,
    );
    await queryRunner.query(
      `CREATE TYPE "EnrollmentStatus" AS ENUM ('NEW', 'SENT', 'FAILED', 'HANDLED')`,
    );

    await queryRunner.query(`
      CREATE TABLE "user" (
        "id" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "email" TEXT NOT NULL,
        "emailVerified" BOOLEAN NOT NULL DEFAULT false,
        "image" TEXT,
        "role" "UserRole" NOT NULL DEFAULT 'NONE',
        "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "user_pkey" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "session" (
        "id" TEXT NOT NULL,
        "expiresAt" TIMESTAMP(3) NOT NULL,
        "token" TEXT NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "ipAddress" TEXT,
        "userAgent" TEXT,
        "userId" TEXT NOT NULL,
        CONSTRAINT "session_pkey" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "account" (
        "id" TEXT NOT NULL,
        "accountId" TEXT NOT NULL,
        "providerId" TEXT NOT NULL,
        "userId" TEXT NOT NULL,
        "accessToken" TEXT,
        "refreshToken" TEXT,
        "idToken" TEXT,
        "accessTokenExpiresAt" TIMESTAMP(3),
        "refreshTokenExpiresAt" TIMESTAMP(3),
        "scope" TEXT,
        "password" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "account_pkey" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "verification" (
        "id" TEXT NOT NULL,
        "identifier" TEXT NOT NULL,
        "value" TEXT NOT NULL,
        "expiresAt" TIMESTAMP(3) NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "verification_pkey" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "passkey" (
        "id" TEXT NOT NULL,
        "name" TEXT,
        "publicKey" TEXT NOT NULL,
        "userId" TEXT NOT NULL,
        "credentialID" TEXT NOT NULL,
        "counter" INTEGER NOT NULL,
        "deviceType" TEXT NOT NULL,
        "backedUp" BOOLEAN NOT NULL,
        "transports" TEXT,
        "createdAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
        "aaguid" TEXT,
        CONSTRAINT "passkey_pkey" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "SiteHome" (
        "id" TEXT NOT NULL,
        "heroTitle" TEXT NOT NULL,
        "heroSubtitle" TEXT NOT NULL,
        "bodyText" TEXT NOT NULL,
        "ctaPrimaryLabel" TEXT NOT NULL,
        "ctaPrimaryHref" TEXT NOT NULL,
        "ctaSecondaryLabel" TEXT,
        "ctaSecondaryHref" TEXT,
        "heroImageKey" TEXT,
        "logoKey" TEXT,
        "faviconKey" TEXT,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "SiteHome_pkey" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "Person" (
        "id" TEXT NOT NULL,
        "role" "PersonRole" NOT NULL,
        "name" TEXT NOT NULL,
        "bio" TEXT NOT NULL,
        "photoKey" TEXT,
        "weightKg" DOUBLE PRECISION,
        "titles" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "published" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "Person_pkey" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "TrainingSlot" (
        "id" TEXT NOT NULL,
        "day" "WeekDay" NOT NULL,
        "startTime" TEXT NOT NULL,
        "endTime" TEXT NOT NULL,
        "modality" TEXT NOT NULL,
        "level" TEXT,
        "note" TEXT,
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "published" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "TrainingSlot_pkey" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "Event" (
        "id" TEXT NOT NULL,
        "title" TEXT NOT NULL,
        "date" TIMESTAMP(3) NOT NULL,
        "location" TEXT,
        "description" TEXT,
        "opponent" TEXT,
        "result" TEXT,
        "imageKey" TEXT,
        "published" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "Post" (
        "id" TEXT NOT NULL,
        "title" TEXT NOT NULL,
        "slug" TEXT NOT NULL,
        "excerpt" TEXT,
        "body" TEXT NOT NULL,
        "coverKey" TEXT,
        "published" BOOLEAN NOT NULL DEFAULT false,
        "publishedAt" TIMESTAMP(3),
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "Post_pkey" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "GalleryItem" (
        "id" TEXT NOT NULL,
        "imageKey" TEXT NOT NULL,
        "alt" TEXT,
        "album" TEXT,
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "published" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "GalleryItem_pkey" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "ContactSettings" (
        "id" TEXT NOT NULL,
        "address" TEXT,
        "mapEmbedUrl" TEXT,
        "latitude" DOUBLE PRECISION,
        "longitude" DOUBLE PRECISION,
        "phone" TEXT,
        "email" TEXT,
        "instagramUrl" TEXT,
        "facebookUrl" TEXT,
        "youtubeUrl" TEXT,
        "openingHours" JSONB,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "ContactSettings_pkey" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "Enrollment" (
        "id" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "email" TEXT NOT NULL,
        "phone" TEXT,
        "message" TEXT,
        "status" "EnrollmentStatus" NOT NULL DEFAULT 'NEW',
        "privacyConsent" BOOLEAN NOT NULL DEFAULT false,
        "consentAt" TIMESTAMP(3),
        "erasedAt" TIMESTAMP(3),
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "Enrollment_pkey" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(
      `CREATE UNIQUE INDEX "user_email_key" ON "user"("email")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "session_token_key" ON "session"("token")`,
    );
    await queryRunner.query(
      `CREATE INDEX "passkey_userId_idx" ON "passkey"("userId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "Person_role_published_idx" ON "Person"("role", "published")`,
    );
    await queryRunner.query(
      `CREATE INDEX "Person_sortOrder_idx" ON "Person"("sortOrder")`,
    );
    await queryRunner.query(
      `CREATE INDEX "TrainingSlot_day_published_idx" ON "TrainingSlot"("day", "published")`,
    );
    await queryRunner.query(`CREATE INDEX "Event_date_idx" ON "Event"("date")`);
    await queryRunner.query(
      `CREATE INDEX "Event_published_idx" ON "Event"("published")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "Post_slug_key" ON "Post"("slug")`,
    );
    await queryRunner.query(
      `CREATE INDEX "Post_published_publishedAt_idx" ON "Post"("published", "publishedAt")`,
    );
    await queryRunner.query(`CREATE INDEX "Post_slug_idx" ON "Post"("slug")`);
    await queryRunner.query(
      `CREATE INDEX "GalleryItem_published_sortOrder_idx" ON "GalleryItem"("published", "sortOrder")`,
    );
    await queryRunner.query(
      `CREATE INDEX "Enrollment_status_createdAt_idx" ON "Enrollment"("status", "createdAt")`,
    );

    await queryRunner.query(`
      ALTER TABLE "session"
      ADD CONSTRAINT "session_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "user"("id")
      ON DELETE CASCADE ON UPDATE CASCADE
    `);
    await queryRunner.query(`
      ALTER TABLE "account"
      ADD CONSTRAINT "account_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "user"("id")
      ON DELETE CASCADE ON UPDATE CASCADE
    `);
    await queryRunner.query(`
      ALTER TABLE "passkey"
      ADD CONSTRAINT "passkey_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "user"("id")
      ON DELETE CASCADE ON UPDATE CASCADE
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "passkey" DROP CONSTRAINT "passkey_userId_fkey"`,
    );
    await queryRunner.query(
      `ALTER TABLE "account" DROP CONSTRAINT "account_userId_fkey"`,
    );
    await queryRunner.query(
      `ALTER TABLE "session" DROP CONSTRAINT "session_userId_fkey"`,
    );

    await queryRunner.query(`DROP TABLE IF EXISTS "Enrollment"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ContactSettings"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "GalleryItem"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "Post"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "Event"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "TrainingSlot"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "Person"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "SiteHome"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "passkey"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "verification"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "account"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "session"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "user"`);

    await queryRunner.query(`DROP TYPE IF EXISTS "EnrollmentStatus"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "WeekDay"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "PersonRole"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "UserRole"`);
  }
}
