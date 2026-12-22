import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { MigrationInterface, QueryRunner } from "typeorm";
import { GALLERY_ALBUM_CATEGORIES, MODALITY_CATEGORIES, normalizeSourceText, translationStatus } from "@vh/shared";
import { ClubHistory1765400000000 } from "./1765400000000-ClubHistory";
import { HomeSections1765500000000 } from "./1765500000000-HomeSections";
import { ContentTranslations1765600000000 } from "./1765600000000-ContentTranslations";
import { ContentTranslationUpdatedByFk1765700000000 } from "./1765700000000-ContentTranslationUpdatedByFk";
import { PaymentChargeMemberFk1765800000000 } from "./1765800000000-PaymentChargeMemberFk";
import { TrainingSlotModalityCanonical1765900000000 } from "./1765900000000-TrainingSlotModalityCanonical";
import { HeroImagePosition1766000000000 } from "./1766000000000-HeroImagePosition";
import { UserActive1766100000000 } from "./1766100000000-UserActive";
import { NavItem1766200000000 } from "./1766200000000-NavItem";
import { NavItemManualLabels1766300000000 } from "./1766300000000-NavItemManualLabels";
import { SmartBilling1766400000000 } from "./1766400000000-SmartBilling";
import { HeroImageMode1766500000000 } from "./1766500000000-HeroImageMode";
import { RegistrationWaiverAndMonthlyFee1766600000000 } from "./1766600000000-RegistrationWaiverAndMonthlyFee";
import { Notifications1766700000000 } from "./1766700000000-Notifications";
import { SlugRedirects1766800000000 } from "./1766800000000-SlugRedirects";
import { PlansModuleFlag1766900000000 } from "./1766900000000-PlansModuleFlag";
import { PaymentReceiptsModuleFlag1768400000000 } from "./1768400000000-PaymentReceiptsModuleFlag";
import { HeaderBrandWordmark1768500000000 } from "./1768500000000-HeaderBrandWordmark";
import { AssociationCoordinates1768600000000 } from "./1768600000000-AssociationCoordinates";
import { HomeClubPillars1768700000000 } from "./1768700000000-HomeClubPillars";
import { PersonCareer1768800000000 } from "./1768800000000-PersonCareer";
import { AssociationLogo1768900000000 } from "./1768900000000-AssociationLogo";
import { FightersHeaderTitles1769000000000 } from "./1769000000000-FightersHeaderTitles";
import { SmtpSettings1769100000000 } from "./1769100000000-SmtpSettings";
import { HistoryFounderPerson1769200000000 } from "./1769200000000-HistoryFounderPerson";
import { DynamicSiteLimits1769300000000 } from "./1769300000000-DynamicSiteLimits";
import { GalleryAlbums1769400000000 } from "./1769400000000-GalleryAlbums";
import { PersonMilestoneOrder1769500000000 } from "./1769500000000-PersonMilestoneOrder";
import {
  ASSISTANT_ADMIN_VIEW_SQL,
  ASSISTANT_EDITOR_VIEWS,
  ASSISTANT_PUBLIC_VIEW_SQL,
  ASSISTANT_ROLES,
  ASSISTANT_SENSITIVE_COLUMNS,
  AssistantSqlViews1769600000000,
} from "./1769600000000-AssistantSqlViews";
import { EmailTemplates1767000000000 } from "./1767000000000-EmailTemplates";
import { PushSubscription1767100000000 } from "./1767100000000-PushSubscription";
import { HomeFeaturedModalities1767200000000 } from "./1767200000000-HomeFeaturedModalities";
import { HomeFeaturedPeople1767300000000 } from "./1767300000000-HomeFeaturedPeople";
import { PersonModalities1767400000000 } from "./1767400000000-PersonModalities";
import { TrainingSlotModalities1767500000000 } from "./1767500000000-TrainingSlotModalities";
import { EmailLayoutAppearance1767600000000 } from "./1767600000000-EmailLayoutAppearance";
import { PresidentRole1767700000000 } from "./1767700000000-PresidentRole";
import { PresidentUnique1767710000000 } from "./1767710000000-PresidentUnique";
import { CustomPage1767900000000 } from "./1767900000000-CustomPage";
import { Graduations1768000000000 } from "./1768000000000-Graduations";
import { AssociationPostCategoryVarchar1768100000000 } from "./1768100000000-AssociationPostCategoryVarchar";
import { AthleteWelcomeEmail1768200000000 } from "./1768200000000-AthleteWelcomeEmail";
import { TwoFactorEmailCode1770200000000 } from "./1770200000000-TwoFactorEmailCode";
import { PublicPush1770300000000 } from "./1770300000000-PublicPush";
import { GalleryVideo1770400000000 } from "./1770400000000-GalleryVideo";
import { LoginImage1770500000000 } from "./1770500000000-LoginImage";
import { GalleryAlbumCover1770600000000 } from "./1770600000000-GalleryAlbumCover";
import { GalleryAlbumCategory1770700000000 } from "./1770700000000-GalleryAlbumCategory";
import { ModalityCategory1770800000000 } from "./1770800000000-ModalityCategory";
import { HistoryLeadership1770900000000 } from "./1770900000000-HistoryLeadership";
import { AssociationMenu1771000000000 } from "./1771000000000-AssociationMenu";
import { BillingReminderSendTime1771100000000 } from "./1771100000000-BillingReminderSendTime";
import { BillingRules1768300000000 } from "./1768300000000-BillingRules";

/** Same as apps/api hashSourceText — used to assert the migration stores a matching hash. */
function appHashSourceText(pt: string): string {
  return createHash("sha256").update(normalizeSourceText(pt), "utf8").digest("hex");
}

/** Records every SQL statement a migration issues, whitespace-normalised. */
function recorder() {
  const statements: string[] = [];
  const queryRunner = {
    query: async (sql: string) => {
      statements.push(sql.replace(/\s+/g, " ").trim());
      return [];
    },
  } as unknown as QueryRunner;
  return { statements, queryRunner };
}

async function run(migration: MigrationInterface, direction: "up" | "down") {
  const { statements, queryRunner } = recorder();
  await migration[direction](queryRunner);
  return statements;
}

const find = (statements: string[], fragment: string) =>
  statements.findIndex((s) => s.includes(fragment));

describe("ClubHistory1765400000000", () => {
  const migration = new ClubHistory1765400000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("ClubHistory1765400000000");
  });

  it("up adds the SiteSettings columns, the milestone table, its index and the history module flag", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");

    expect(joined).toContain('ALTER TABLE "SiteSettings"');
    expect(joined).toContain('ADD COLUMN IF NOT EXISTS "historyFoundedYear" INTEGER NULL');
    expect(joined).toContain('ADD COLUMN IF NOT EXISTS "historyFounderName" TEXT NULL');

    const create = sql.find((s) => s.startsWith('CREATE TABLE "HistoryMilestone"'));
    expect(create).toBeDefined();
    for (const column of [
      '"id" TEXT NOT NULL',
      '"year" INTEGER NOT NULL',
      '"title" TEXT NOT NULL',
      '"body" TEXT NOT NULL',
      '"imageKey" TEXT NULL',
      '"sortOrder" INTEGER NOT NULL DEFAULT 0',
      '"createdAt"',
      '"updatedAt"',
      'CONSTRAINT "HistoryMilestone_pkey" PRIMARY KEY ("id")',
    ]) {
      expect(create).toContain(column);
    }

    expect(joined).toContain(
      'CREATE INDEX "HistoryMilestone_sortOrder_idx" ON "HistoryMilestone" ("sortOrder")',
    );

    const flag = sql.find((s) => s.includes('INSERT INTO "ModuleFlag"'));
    expect(flag).toContain("'history'");
    expect(flag).toContain("true");
    expect(flag).toContain('ON CONFLICT ("key") DO NOTHING');
  });

  it("up creates the table before the index that depends on it", async () => {
    const sql = await run(migration, "up");
    expect(find(sql, 'CREATE TABLE "HistoryMilestone"')).toBeGreaterThanOrEqual(0);
    expect(find(sql, 'CREATE TABLE "HistoryMilestone"')).toBeLessThan(
      find(sql, 'CREATE INDEX "HistoryMilestone_sortOrder_idx"'),
    );
  });

  it("down drops the index, table, columns and module flag (idempotently)", async () => {
    const sql = await run(migration, "down");
    const joined = sql.join("\n");

    expect(joined).toContain('DROP INDEX IF EXISTS "HistoryMilestone_sortOrder_idx"');
    expect(joined).toContain('DROP TABLE IF EXISTS "HistoryMilestone"');
    expect(joined).toContain('DROP COLUMN IF EXISTS "historyFoundedYear"');
    expect(joined).toContain('DROP COLUMN IF EXISTS "historyFounderName"');
    expect(joined).toContain(`DELETE FROM "ModuleFlag" WHERE "key" = 'history'`);

    expect(find(sql, "DROP INDEX")).toBeLessThan(find(sql, "DROP TABLE"));
  });

  it("down does not touch other module flags or tables", async () => {
    const joined = (await run(migration, "down")).join("\n");
    expect(joined).not.toMatch(/DROP TABLE IF EXISTS "(?!HistoryMilestone")/);
    expect(joined).not.toMatch(/DELETE FROM "ModuleFlag"(?! WHERE "key" = 'history')/);
  });
});

describe("HomeSections1765500000000", () => {
  const migration = new HomeSections1765500000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("HomeSections1765500000000");
  });

  it("up adds the new SiteHome columns with safe defaults", async () => {
    const sql = await run(migration, "up");
    const alter = sql.find((s) => s.startsWith('ALTER TABLE "SiteHome"'));
    expect(alter).toBeDefined();

    expect(alter).toContain('ADD COLUMN IF NOT EXISTS "clubIntro" TEXT NULL');
    expect(alter).toContain('ADD COLUMN IF NOT EXISTS "quickInfoCtaLabel" TEXT NULL');
    expect(alter).toMatch(/"sectionOrder" JSONB NOT NULL DEFAULT '\[.*\]'::jsonb/);
    expect(alter).toMatch(/"sectionVisibility" JSONB NOT NULL DEFAULT '\{.*\}'::jsonb/);

    for (const key of [
      "club",
      "modalities",
      "schedule",
      "people",
      "plans",
      "newsEvents",
      "sponsors",
      "faq",
      "contact",
    ]) {
      expect(alter).toContain(`"${key}"`);
      expect(alter).toContain(`"${key}":true`);
    }
  });

  it("up backfills clubIntro from bodyText only where clubIntro is empty and bodyText is non-empty", async () => {
    const sql = await run(migration, "up");
    const update = sql.find((s) => s.startsWith('UPDATE "SiteHome"'));
    expect(update).toBeDefined();
    expect(update).toContain('SET "clubIntro" = "bodyText"');
    expect(update).toContain('"clubIntro" IS NULL');
    expect(update).toContain('"bodyText" IS NOT NULL');
    expect(update).toContain(`"bodyText" <> ''`);
  });

  it("up adds the columns before backfilling", async () => {
    const sql = await run(migration, "up");
    expect(find(sql, 'ALTER TABLE "SiteHome"')).toBeLessThan(find(sql, 'UPDATE "SiteHome"'));
  });

  it("down drops every column added by up", async () => {
    const sql = await run(migration, "down");
    const joined = sql.join("\n");
    expect(joined).toContain('ALTER TABLE "SiteHome"');
    for (const column of ["clubIntro", "quickInfoCtaLabel", "sectionOrder", "sectionVisibility"]) {
      expect(joined).toContain(`DROP COLUMN IF EXISTS "${column}"`);
    }
    expect(joined).not.toContain("UPDATE");
    expect(joined).not.toContain("DROP TABLE");
  });
});

describe("ContentTranslations1765600000000", () => {
  const migration = new ContentTranslations1765600000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("ContentTranslations1765600000000");
  });

  it("up creates the table with every column, the unique key and the checks", async () => {
    const sql = await run(migration, "up");
    const create = sql.find((s) => s.startsWith('CREATE TABLE "ContentTranslation"'));
    expect(create).toBeDefined();
    for (const column of [
      '"id" TEXT NOT NULL',
      '"entityType" VARCHAR(40) NOT NULL',
      '"entityId" VARCHAR(128) NOT NULL',
      '"field" VARCHAR(60) NOT NULL',
      '"locale" VARCHAR(5) NOT NULL',
      '"value" TEXT NOT NULL',
      `"source" VARCHAR(10) NOT NULL DEFAULT 'deepl'`,
      '"sourceHash" VARCHAR(64) NOT NULL',
      '"updatedAt" TIMESTAMPTZ NOT NULL',
      '"updatedBy" VARCHAR(64) NULL',
      'CONSTRAINT "ContentTranslation_pkey" PRIMARY KEY ("id")',
      'UNIQUE ("entityType", "entityId", "field", "locale")',
      `CHECK ("source" IN ('deepl', 'manual'))`,
      `CHECK ("locale" IN ('en', 'es', 'fr'))`,
    ]) {
      expect(create).toContain(column);
    }
  });

  it("up creates the table before the (entityType, entityId) index", async () => {
    const sql = await run(migration, "up");
    expect(find(sql, 'CREATE TABLE "ContentTranslation"')).toBeGreaterThanOrEqual(0);
    expect(find(sql, 'CREATE TABLE "ContentTranslation"')).toBeLessThan(
      find(sql, 'CREATE INDEX "ContentTranslation_entityType_entityId_idx"'),
    );
    expect(sql.join("\n")).toContain('ON "ContentTranslation" ("entityType", "entityId")');
  });

  it("down drops the index then the table, idempotently, and nothing else", async () => {
    const sql = await run(migration, "down");
    const joined = sql.join("\n");
    expect(joined).toContain('DROP INDEX IF EXISTS "ContentTranslation_entityType_entityId_idx"');
    expect(joined).toContain('DROP TABLE IF EXISTS "ContentTranslation"');
    expect(find(sql, "DROP INDEX")).toBeLessThan(find(sql, "DROP TABLE"));
    expect(joined).not.toMatch(/DROP TABLE IF EXISTS "(?!ContentTranslation")/);
  });
});

describe("ContentTranslationUpdatedByFk1765700000000", () => {
  const migration = new ContentTranslationUpdatedByFk1765700000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("ContentTranslationUpdatedByFk1765700000000");
  });

  it("up clears dangling authors, then adds the FK to user(id) with ON DELETE SET NULL", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");
    expect(find(sql, "SET \"updatedBy\" = NULL")).toBeGreaterThanOrEqual(0);
    expect(find(sql, "SET \"updatedBy\" = NULL")).toBeLessThan(find(sql, "ADD CONSTRAINT"));
    expect(joined).toContain('ADD CONSTRAINT "ContentTranslation_updatedBy_fkey"');
    expect(joined).toContain('FOREIGN KEY ("updatedBy") REFERENCES "user"("id")');
    expect(joined).toContain("ON DELETE SET NULL");
  });

  it("down drops only that constraint, idempotently", async () => {
    const sql = await run(migration, "down");
    expect(sql).toEqual([
      'ALTER TABLE "ContentTranslation" DROP CONSTRAINT IF EXISTS "ContentTranslation_updatedBy_fkey"',
    ]);
  });
});

describe("PaymentChargeMemberFk1765800000000", () => {
  const migration = new PaymentChargeMemberFk1765800000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("PaymentChargeMemberFk1765800000000");
  });

  it("up pre-checks mismatches, then adds Charge UNIQUE (id, memberId) and composite FK", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");
    expect(find(sql, 'FROM "Payment" p')).toBeGreaterThanOrEqual(0);
    expect(find(sql, 'FROM "Payment" p')).toBeLessThan(find(sql, "Charge_id_memberId_key"));
    expect(joined).toContain('ADD CONSTRAINT "Charge_id_memberId_key" UNIQUE ("id", "memberId")');
    expect(joined).toContain('DROP CONSTRAINT IF EXISTS "Payment_chargeId_fkey"');
    expect(joined).toContain('ADD CONSTRAINT "Payment_charge_member_fkey"');
    expect(joined).toContain('FOREIGN KEY ("chargeId", "memberId") REFERENCES "Charge"("id", "memberId")');
    expect(joined).toContain("ON DELETE CASCADE");
  });

  it("up throws a clear error listing payment ids when mismatches exist", async () => {
    const queryRunner = {
      query: async (sql: string) => {
        if (sql.includes('FROM "Payment" p')) {
          return [
            {
              paymentId: "pay-bad",
              chargeId: "c1",
              paymentMemberId: "m-wrong",
              chargeMemberId: "m1",
            },
          ];
        }
        return [];
      },
    } as unknown as QueryRunner;
    await expect(migration.up(queryRunner)).rejects.toThrow(/pay-bad/);
    await expect(migration.up(queryRunner)).rejects.toThrow(/Cannot add Payment_charge_member_fkey/);
  });

  it("down restores Payment_chargeId_fkey then drops Charge_id_memberId_key", async () => {
    const sql = await run(migration, "down");
    const joined = sql.join("\n");
    expect(find(sql, "Payment_charge_member_fkey")).toBeLessThan(find(sql, "Payment_chargeId_fkey"));
    expect(find(sql, "Payment_chargeId_fkey")).toBeLessThan(find(sql, "Charge_id_memberId_key"));
    expect(joined).toContain('DROP CONSTRAINT IF EXISTS "Payment_charge_member_fkey"');
    expect(joined).toContain('ADD CONSTRAINT "Payment_chargeId_fkey"');
    expect(joined).toContain('DROP CONSTRAINT IF EXISTS "Charge_id_memberId_key"');
  });
});

describe("TrainingSlotModalityCanonical1765900000000", () => {
  const migration = new TrainingSlotModalityCanonical1765900000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("TrainingSlotModalityCanonical1765900000000");
  });

  it("up backfills null FKs, selects drifted text before overwrite, then reports orphans", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");
    expect(find(sql, 'UPDATE "TrainingSlot" AS ts')).toBeGreaterThanOrEqual(0);
    expect(find(sql, 'AND ts."modalityId" IS NULL')).toBeGreaterThanOrEqual(0);
    expect(joined).toContain('ts."modality" AS "oldText"');
    expect(joined).toContain('m."name" AS "newName"');
    expect(joined).toContain('SET "modality" = m."name"');
    expect(find(sql, 'ts."modality" AS "oldText"')).toBeLessThan(
      find(sql, 'SET "modality" = m."name"'),
    );
    expect(find(sql, 'WHERE ts."modalityId" IS NULL')).toBeGreaterThan(
      find(sql, 'SET "modality" = m."name"'),
    );
  });

  it("up warns about text overwrites and unmatched slots but does not throw", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const queryRunner = {
      query: async (sql: string) => {
        if (sql.includes('"oldText"') && sql.includes("SELECT")) {
          return [{ id: "slot-drift", oldText: "Stale", newName: "Kickboxing" }];
        }
        if (sql.includes('WHERE ts."modalityId" IS NULL') && sql.includes("SELECT")) {
          return [{ id: "slot-orphan", modality: "Sparring / Técnica" }];
        }
        return [];
      },
    } as unknown as QueryRunner;
    await expect(migration.up(queryRunner)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("slot-drift"));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("Stale → Kickboxing"));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("cannot be undone"));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("slot-orphan"));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("Sparring / Técnica"));
    warn.mockRestore();
  });

  it("down is a no-op (data-only)", async () => {
    const sql = await run(migration, "down");
    expect(sql).toEqual([]);
  });
});

describe("HeroImagePosition1766000000000", () => {
  const migration = new HeroImagePosition1766000000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("HeroImagePosition1766000000000");
  });

  it("up adds nullable heroImagePosition on SiteHome", async () => {
    const sql = await run(migration, "up");
    const alter = sql.find((s) => s.startsWith('ALTER TABLE "SiteHome"'));
    expect(alter).toContain('ADD COLUMN IF NOT EXISTS "heroImagePosition" TEXT NULL');
  });

  it("down drops heroImagePosition", async () => {
    const sql = await run(migration, "down");
    expect(sql.join("\n")).toContain('DROP COLUMN IF EXISTS "heroImagePosition"');
  });
});

describe("HeroImageMode1766500000000", () => {
  const migration = new HeroImageMode1766500000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("HeroImageMode1766500000000");
  });

  it("up creates the enum and adds heroImageMode defaulting to BACKGROUND", async () => {
    const sql = await run(migration, "up");
    expect(sql[0]).toContain(`CREATE TYPE "HeroImageMode" AS ENUM ('BACKGROUND', 'FEATURE')`);
    const alter = sql.find((s) => s.startsWith('ALTER TABLE "SiteHome"'));
    expect(alter).toContain('ADD COLUMN IF NOT EXISTS "heroImageMode" "HeroImageMode" NOT NULL DEFAULT \'BACKGROUND\'');
  });

  it("down drops the column before the enum type", async () => {
    const sql = await run(migration, "down");
    const dropColumn = sql.findIndex((s) => s.includes('DROP COLUMN IF EXISTS "heroImageMode"'));
    const dropType = sql.findIndex((s) => s.includes('DROP TYPE IF EXISTS "HeroImageMode"'));
    expect(dropColumn).toBeGreaterThanOrEqual(0);
    expect(dropType).toBeGreaterThanOrEqual(0);
    expect(dropColumn).toBeLessThan(dropType);
  });
});

describe("UserActive1766100000000", () => {
  const migration = new UserActive1766100000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("UserActive1766100000000");
  });

  it("up adds a NOT NULL active column defaulting to true (idempotent)", async () => {
    const sql = await run(migration, "up");
    expect(sql).toHaveLength(1);
    expect(sql[0]).toContain('ALTER TABLE "user"');
    expect(sql[0]).toContain('ADD COLUMN IF NOT EXISTS "active" BOOLEAN NOT NULL DEFAULT true');
  });

  it("down drops the active column", async () => {
    const sql = await run(migration, "down");
    expect(sql.join("\n")).toContain('ALTER TABLE "user" DROP COLUMN IF EXISTS "active"');
  });
});

describe("NavItem1766200000000", () => {
  const migration = new NavItem1766200000000();

  /** Fake runner: records SQL + params and answers the COUNT(*) guard with `existing`. */
  function navRunner(existing: number) {
    const calls: Array<{ sql: string; params?: unknown[] }> = [];
    const queryRunner = {
      query: async (sql: string, params?: unknown[]) => {
        const normalised = sql.replace(/\s+/g, " ").trim();
        calls.push({ sql: normalised, params });
        if (normalised.startsWith("SELECT COUNT(*)")) return [{ count: existing }];
        return [];
      },
    } as unknown as QueryRunner;
    return { calls, queryRunner };
  }

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("NavItem1766200000000");
  });

  it("up creates the table, self FK (RESTRICT) and the three indexes", async () => {
    const { calls, queryRunner } = navRunner(0);
    await migration.up(queryRunner);
    const sql = calls.map((c) => c.sql);
    const create = sql.find((s) => s.startsWith('CREATE TABLE IF NOT EXISTS "NavItem"'));
    expect(create).toBeDefined();
    for (const fragment of [
      '"id" TEXT NOT NULL',
      '"key" TEXT NOT NULL',
      '"parentId" TEXT NULL',
      '"href" TEXT NULL',
      '"label" TEXT NOT NULL',
      '"sortOrder" INTEGER NOT NULL DEFAULT 0',
      '"visible" BOOLEAN NOT NULL DEFAULT true',
      '"openInNewTab" BOOLEAN NOT NULL DEFAULT false',
      'CONSTRAINT "NavItem_pkey" PRIMARY KEY ("id")',
      'FOREIGN KEY ("parentId") REFERENCES "NavItem" ("id") ON DELETE RESTRICT',
    ]) {
      expect(create).toContain(fragment);
    }
    const joined = sql.join("\n");
    expect(joined).toContain('CREATE UNIQUE INDEX IF NOT EXISTS "NavItem_key_key" ON "NavItem" ("key")');
    expect(joined).toContain('"NavItem_parentId_idx" ON "NavItem" ("parentId")');
    expect(joined).toContain('"NavItem_parentId_sortOrder_idx" ON "NavItem" ("parentId", "sortOrder")');
  });

  it("up seeds the public IA when the table is empty, História first under O Clube", async () => {
    const { calls, queryRunner } = navRunner(0);
    await migration.up(queryRunner);
    const inserts = calls.filter((c) => c.sql.startsWith('INSERT INTO "NavItem"'));
    expect(inserts).toHaveLength(14);
    const rows = inserts.map((c) => {
      const [id, key, parentId, href, label, sortOrder] = c.params as [
        string,
        string,
        string | null,
        string | null,
        string,
        number,
      ];
      return { id, key, parentId, href, label, sortOrder };
    });
    // Frozen at migration time — do not import DEFAULT_NAV_SEED (editing nav-seed.ts must not break this).
    expect(rows).toEqual([
      { id: "nav_home", key: "home", parentId: null, href: "/", label: "Início", sortOrder: 0 },
      { id: "nav_club", key: "club", parentId: null, href: null, label: "O Clube", sortOrder: 1 },
      {
        id: "nav_history",
        key: "history",
        parentId: "nav_club",
        href: "/historia",
        label: "História",
        sortOrder: 0,
      },
      {
        id: "nav_coaches",
        key: "coaches",
        parentId: "nav_club",
        href: "/coaches",
        label: "Coaches",
        sortOrder: 1,
      },
      {
        id: "nav_fighters",
        key: "fighters",
        parentId: "nav_club",
        href: "/lutadores",
        label: "Lutadores",
        sortOrder: 2,
      },
      {
        id: "nav_sponsors",
        key: "sponsors",
        parentId: "nav_club",
        href: "/patrocinadores",
        label: "Patrocinadores",
        sortOrder: 3,
      },
      {
        id: "nav_modalities",
        key: "modalities",
        parentId: null,
        href: "/modalidades",
        label: "Modalidades",
        sortOrder: 2,
      },
      {
        id: "nav_schedule",
        key: "schedule",
        parentId: null,
        href: "/horarios",
        label: "Horários",
        sortOrder: 3,
      },
      {
        id: "nav_novidades",
        key: "news_group",
        parentId: null,
        href: null,
        label: "Novidades",
        sortOrder: 4,
      },
      {
        id: "nav_news",
        key: "news",
        parentId: "nav_novidades",
        href: "/noticias",
        label: "Notícias",
        sortOrder: 0,
      },
      {
        id: "nav_events",
        key: "events",
        parentId: "nav_novidades",
        href: "/eventos",
        label: "Eventos",
        sortOrder: 1,
      },
      {
        id: "nav_gallery",
        key: "gallery",
        parentId: "nav_novidades",
        href: "/galeria",
        label: "Galeria",
        sortOrder: 2,
      },
      {
        id: "nav_association",
        key: "association",
        parentId: null,
        href: "/associacao",
        label: "Associação",
        sortOrder: 5,
      },
      {
        id: "nav_contact",
        key: "contact",
        parentId: null,
        href: "/contactos",
        label: "Contactos",
        sortOrder: 6,
      },
    ]);

    const club = rows.filter((r) => r.parentId === "nav_club").sort((a, b) => a.sortOrder - b.sortOrder);
    expect(club.map((r) => r.key)).toEqual(["history", "coaches", "fighters", "sponsors"]);
    expect(club[0]).toMatchObject({ id: "nav_history", href: "/historia", label: "História" });

    const top = rows.filter((r) => r.parentId === null).sort((a, b) => a.sortOrder - b.sortOrder);
    expect(top.map((r) => r.id)).toEqual([
      "nav_home",
      "nav_club",
      "nav_modalities",
      "nav_schedule",
      "nav_novidades",
      "nav_association",
      "nav_contact",
    ]);
    expect(rows.find((r) => r.id === "nav_club")?.href).toBeNull();
    expect(rows.find((r) => r.id === "nav_novidades")?.href).toBeNull();
    const novidades = rows.filter((r) => r.parentId === "nav_novidades").map((r) => r.href);
    expect(novidades).toEqual(["/noticias", "/eventos", "/galeria"]);
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
  });

  it("up inserts every parent before its children (FK order)", async () => {
    const { calls, queryRunner } = navRunner(0);
    await migration.up(queryRunner);
    const seen = new Set<string>();
    for (const call of calls.filter((c) => c.sql.startsWith('INSERT INTO "NavItem"'))) {
      const [id, , parentId] = call.params as [string, string, string | null];
      if (parentId) expect(seen.has(parentId), `${id} before parent ${parentId}`).toBe(true);
      seen.add(id);
    }
  });

  it("up does not seed again when the table already has rows (COUNT guard)", async () => {
    const { calls, queryRunner } = navRunner(14);
    await migration.up(queryRunner);
    expect(calls.some((c) => c.sql.startsWith("SELECT COUNT(*)"))).toBe(true);
    expect(calls.filter((c) => c.sql.startsWith('INSERT INTO "NavItem"'))).toHaveLength(0);

    const edited = navRunner("3" as unknown as number);
    await migration.up(edited.queryRunner);
    expect(edited.calls.filter((c) => c.sql.startsWith('INSERT INTO "NavItem"'))).toHaveLength(0);
  });

  it("down removes nav translations, indexes and the table (idempotently)", async () => {
    const sql = await run(migration, "down");
    const joined = sql.join("\n");
    expect(joined).toContain(`DELETE FROM "ContentTranslation" WHERE "entityType" = 'nav_item'`);
    expect(joined).toContain('DROP INDEX IF EXISTS "NavItem_parentId_sortOrder_idx"');
    expect(joined).toContain('DROP INDEX IF EXISTS "NavItem_parentId_idx"');
    expect(joined).toContain('DROP INDEX IF EXISTS "NavItem_key_key"');
    expect(joined).toContain('DROP TABLE IF EXISTS "NavItem"');
    expect(find(sql, "DROP INDEX")).toBeLessThan(find(sql, "DROP TABLE"));
  });
});

describe("NavItemManualLabels1766300000000", () => {
  const migration = new NavItemManualLabels1766300000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("NavItemManualLabels1766300000000");
  });

  it("up inserts manual en/es/fr label rows for seeded nav keys with ON CONFLICT DO NOTHING", async () => {
    const sql = await run(migration, "up");
    expect(sql).toHaveLength(42);
    expect(sql.every((s) => s.startsWith('INSERT INTO "ContentTranslation"'))).toBe(true);
    expect(sql.every((s) => s.includes(`'nav_item'`))).toBe(true);
    expect(sql.every((s) => s.includes(`'label'`))).toBe(true);
    expect(sql.every((s) => s.includes(`'manual'`))).toBe(true);
    expect(sql.every((s) => s.includes(`ON CONFLICT ("entityType", "entityId", "field", "locale") DO NOTHING`))).toBe(
      true,
    );
  });

  it("up uses deterministic ids and locale-specific labels from the navigation copy", async () => {
    const calls: Array<{ sql: string; params?: unknown[] }> = [];
    const queryRunner = {
      query: async (sql: string, params?: unknown[]) => {
        calls.push({ sql: sql.replace(/\s+/g, " ").trim(), params });
        return [];
      },
    } as unknown as QueryRunner;
    await migration.up(queryRunner);
    const rows = calls.map(
      (c) => c.params as [string, "en" | "es" | "fr", string, string, string, string],
    );

    const homeHash = appHashSourceText("Início");
    expect(rows).toContainEqual([
      "nav_item_label_home_en",
      "en",
      "Home",
      homeHash,
      "home",
      "Início",
    ]);
    expect(rows).toContainEqual([
      "nav_item_label_news_group_en",
      "en",
      "Newsroom",
      appHashSourceText("Novidades"),
      "news_group",
      "Novidades",
    ]);
    expect(rows).toContainEqual([
      "nav_item_label_modalities_en",
      "en",
      "Classes",
      appHashSourceText("Modalidades"),
      "modalities",
      "Modalidades",
    ]);
    expect(rows).toContainEqual([
      "nav_item_label_club_fr",
      "fr",
      "Le Club",
      appHashSourceText("O Clube"),
      "club",
      "O Clube",
    ]);
    expect(rows).toContainEqual([
      "nav_item_label_events_fr",
      "fr",
      "Événements",
      appHashSourceText("Eventos"),
      "events",
      "Eventos",
    ]);
    expect(rows).toContainEqual([
      "nav_item_label_association_es",
      "es",
      "Asociación",
      appHashSourceText("Associação"),
      "association",
      "Associação",
    ]);
    expect(rows).toContainEqual([
      "nav_item_label_gallery_es",
      "es",
      "Galería",
      appHashSourceText("Galeria"),
      "gallery",
      "Galeria",
    ]);
    expect(new Set(rows.map((r) => `${r[4]}:${r[1]}`)).size).toBe(42);
  });

  it("up stores a real sourceHash matching the app helper so translationStatus is up-to-date", async () => {
    const calls: Array<{ sql: string; params?: unknown[] }> = [];
    const queryRunner = {
      query: async (sql: string, params?: unknown[]) => {
        calls.push({ sql: sql.replace(/\s+/g, " ").trim(), params });
        return [];
      },
    } as unknown as QueryRunner;
    await migration.up(queryRunner);

    const homeEn = calls
      .map((c) => c.params as [string, string, string, string, string, string])
      .find((p) => p[0] === "nav_item_label_home_en");
    expect(homeEn).toBeDefined();
    const [, , , sourceHash, , ptLabel] = homeEn!;
    expect(ptLabel).toBe("Início");
    expect(sourceHash).toBe(appHashSourceText("Início"));
    expect(sourceHash).not.toBe("0".repeat(64));
    expect(calls.every((c) => (c.params as unknown[])[3] !== "0".repeat(64))).toBe(true);
    expect(calls.every((c) => String(c.sql).includes('AND ni."label" = $6'))).toBe(true);

    expect(
      translationStatus({ source: "manual", sourceHash }, appHashSourceText("Início")),
    ).toBe("manual");
  });

  it("down removes only the manual seeded en/es/fr nav_item labels", async () => {
    const calls: Array<{ sql: string; params?: unknown[] }> = [];
    const queryRunner = {
      query: async (sql: string, params?: unknown[]) => {
        calls.push({ sql: sql.replace(/\s+/g, " ").trim(), params });
        return [];
      },
    } as unknown as QueryRunner;
    await migration.down(queryRunner);
    expect(calls).toHaveLength(1);
    expect(calls[0].sql).toContain('DELETE FROM "ContentTranslation" ct USING "NavItem" ni');
    expect(calls[0].sql).toContain(`ct."source" = 'manual'`);
    expect(calls[0].sql).toContain(`ct."locale" IN ('en', 'es', 'fr')`);
    expect(calls[0].params?.[0]).toEqual([
      "home",
      "club",
      "history",
      "coaches",
      "fighters",
      "sponsors",
      "modalities",
      "schedule",
      "news_group",
      "news",
      "events",
      "gallery",
      "association",
      "contact",
    ]);
  });
});

describe("SmartBilling1766400000000", () => {
  const migration = new SmartBilling1766400000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("SmartBilling1766400000000");
  });

  it("up creates PriceGroup, BillingSettings, ChargeKind and charge override columns", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");
    expect(joined).toContain('CREATE TABLE "PriceGroup"');
    expect(joined).toContain('CREATE TABLE "BillingSettings"');
    expect(joined).toContain(`CREATE TYPE "ChargeKind" AS ENUM`);
    expect(joined).toContain('"suggestedAmountCents"');
    expect(joined).toContain('"amountOverridden"');
    expect(joined).toContain('"prorationRatio"');
    expect(joined).toContain("Charge_memberId_kind_period_key");
    expect(joined).toContain('ADD COLUMN IF NOT EXISTS "priceGroupId"');
    expect(find(sql, 'CREATE TABLE "PriceGroup"')).toBeLessThan(
      find(sql, 'ALTER TABLE "Modality"'),
    );
  });

  it("down drops smart billing artefacts in reverse dependency order", async () => {
    const sql = await run(migration, "down");
    const joined = sql.join("\n");
    expect(joined).toContain('DROP TYPE IF EXISTS "ChargeKind"');
    expect(joined).toContain('DROP TABLE IF EXISTS "BillingSettings"');
    expect(joined).toContain('DROP TABLE IF EXISTS "PriceGroup"');
    expect(joined).toContain('DROP COLUMN IF EXISTS "priceGroupId"');
    expect(joined).toContain('DROP COLUMN IF EXISTS "prorationRatio"');
    expect(find(sql, 'DROP TYPE IF EXISTS "ChargeKind"')).toBeLessThan(
      find(sql, 'DROP TABLE IF EXISTS "PriceGroup"'),
    );
  });
});

describe("RegistrationWaiverAndMonthlyFee1766600000000", () => {
  const migration = new RegistrationWaiverAndMonthlyFee1766600000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("RegistrationWaiverAndMonthlyFee1766600000000");
  });

  it("up creates the enum, adds the columns, backfills WAIVED rows as OTHER, then adds the checks", async () => {
    const sql = await run(migration, "up");
    expect(sql[0]).toBe(`CREATE TYPE "ChargeWaiverReason" AS ENUM ('LEGACY', 'OTHER')`);
    const addReason = find(sql, 'ADD COLUMN IF NOT EXISTS "waiverReason" "ChargeWaiverReason"');
    const backfill = find(sql, `SET "waiverReason" = 'OTHER' WHERE "status" = 'WAIVED'`);
    const check = find(sql, `CHECK ("waiverReason" IS NULL OR "status" = 'WAIVED')`);
    expect(addReason).toBeGreaterThan(0);
    expect(backfill).toBeGreaterThan(addReason);
    expect(check).toBeGreaterThan(backfill);
    const addFee = find(sql, 'ADD COLUMN IF NOT EXISTS "monthlyFeeCents" INTEGER');
    expect(addFee).toBeGreaterThan(check);
    expect(find(sql, `CHECK ("monthlyFeeCents" IS NULL OR "monthlyFeeCents" >= 0)`)).toBeGreaterThan(addFee);
  });

  it("up never drops data (training plans stay for a later migration)", async () => {
    const sql = await run(migration, "up");
    expect(sql.some((s) => /DROP|DELETE/.test(s))).toBe(false);
    expect(sql.join("\n")).not.toContain("trainingPlanId");
  });

  it("down removes only what up added, checks before columns, type last", async () => {
    const sql = await run(migration, "down");
    expect(sql).toEqual([
      'ALTER TABLE "Member" DROP CONSTRAINT IF EXISTS "Member_monthlyFeeCents_check"',
      'ALTER TABLE "Member" DROP COLUMN IF EXISTS "monthlyFeeCents"',
      'ALTER TABLE "Charge" DROP CONSTRAINT IF EXISTS "Charge_waiverReason_check"',
      'ALTER TABLE "Charge" DROP COLUMN IF EXISTS "waiverReason"',
      'DROP TYPE IF EXISTS "ChargeWaiverReason"',
    ]);
  });
});

describe("Notifications1766700000000", () => {
  const migration = new Notifications1766700000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("Notifications1766700000000");
  });

  it("up creates the enums, both tables, the unique key and the settings column without touching data", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");
    // Statements that remove or rewrite data ("ON UPDATE CASCADE" inside a FK is fine).
    expect(sql.some((s) => /^(DROP|DELETE|UPDATE)\b/.test(s))).toBe(false);
    for (const type of [
      "NotificationChannel",
      "NotificationAudience",
      "NotificationRecipientChannel",
      "NotificationRecipientStatus",
    ]) {
      expect(joined).toContain(`CREATE TYPE "${type}" AS ENUM`);
    }
    const notification = find(sql, 'CREATE TABLE "Notification"');
    const recipient = find(sql, 'CREATE TABLE "NotificationRecipient"');
    expect(notification).toBeGreaterThan(-1);
    expect(recipient).toBeGreaterThan(notification);
    expect(sql[recipient]).toContain('REFERENCES "Notification"("id") ON DELETE CASCADE');
    expect(sql[recipient]).toContain('REFERENCES "Member"("id") ON DELETE CASCADE');
    expect(sql[notification]).toContain('REFERENCES "user"("id") ON DELETE SET NULL');
    expect(joined).toContain(
      'CREATE UNIQUE INDEX "NotificationRecipient_notification_member_channel_key" ON "NotificationRecipient" ("notificationId", "memberId", "channel")',
    );
    expect(joined).toContain('ADD COLUMN IF NOT EXISTS "whatsappGroupName" VARCHAR(120)');
  });

  it("down reverses up: column, child table, parent table, then the types", async () => {
    const sql = await run(migration, "down");
    expect(sql).toEqual([
      'ALTER TABLE "BillingSettings" DROP COLUMN IF EXISTS "whatsappGroupName"',
      'DROP TABLE IF EXISTS "NotificationRecipient"',
      'DROP TABLE IF EXISTS "Notification"',
      'DROP TYPE IF EXISTS "NotificationRecipientStatus"',
      'DROP TYPE IF EXISTS "NotificationRecipientChannel"',
      'DROP TYPE IF EXISTS "NotificationAudience"',
      'DROP TYPE IF EXISTS "NotificationChannel"',
    ]);
  });
});

describe("SlugRedirects1766800000000", () => {
  const migration = new SlugRedirects1766800000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("SlugRedirects1766800000000");
  });

  it("up creates the table with one target per row and per-target unique old slugs, no data changes", async () => {
    const sql = await run(migration, "up");
    expect(sql.some((s) => /^(DROP|DELETE|UPDATE|INSERT)\b/.test(s))).toBe(false);
    const table = sql[find(sql, 'CREATE TABLE "SlugRedirect"')];
    expect(table).toContain('CHECK (num_nonnulls("modalityId", "postId") = 1)');
    expect(table).toContain('REFERENCES "Modality"("id") ON DELETE CASCADE');
    expect(table).toContain('REFERENCES "Post"("id") ON DELETE CASCADE');
    expect(sql).toContain(
      'CREATE UNIQUE INDEX "SlugRedirect_modality_oldSlug_key" ON "SlugRedirect" ("oldSlug") WHERE "modalityId" IS NOT NULL',
    );
    expect(sql).toContain(
      'CREATE UNIQUE INDEX "SlugRedirect_post_oldSlug_key" ON "SlugRedirect" ("oldSlug") WHERE "postId" IS NOT NULL',
    );
  });

  it("down drops only the table", async () => {
    expect(await run(migration, "down")).toEqual(['DROP TABLE IF EXISTS "SlugRedirect"']);
  });
});

describe("PlansModuleFlag1766900000000", () => {
  const migration = new PlansModuleFlag1766900000000();

  it("up only seeds the «plans» flag (off) and keeps an existing toggle", async () => {
    const sql = await run(migration, "up");
    expect(sql).toEqual([
      `INSERT INTO "ModuleFlag" ("key", "enabled", "updatedAt") VALUES ('plans', false, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING`,
    ]);
  });

  it("down removes only that flag row (plans and assignments stay)", async () => {
    expect(await run(migration, "down")).toEqual([`DELETE FROM "ModuleFlag" WHERE "key" = 'plans'`]);
  });
});

describe("PaymentReceiptsModuleFlag1768400000000", () => {
  const migration = new PaymentReceiptsModuleFlag1768400000000();

  it("up seeds the «payment_receipts» flag on by default", async () => {
    const sql = await run(migration, "up");
    expect(sql).toEqual([
      `INSERT INTO "ModuleFlag" ("key", "enabled", "updatedAt") VALUES ('payment_receipts', true, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING`,
    ]);
  });

  it("down removes only that flag row", async () => {
    expect(await run(migration, "down")).toEqual([
      `DELETE FROM "ModuleFlag" WHERE "key" = 'payment_receipts'`,
    ]);
  });
});

describe("HeaderBrandWordmark1768500000000", () => {
  const migration = new HeaderBrandWordmark1768500000000();

  it("up adds the two header brand columns with defaults", async () => {
    const sql = await run(migration, "up");
    expect(sql.join("\n")).toContain('ALTER TABLE "SiteSettings"');
    expect(sql.join("\n")).toContain('"headerBrandLine1"');
    expect(sql.join("\n")).toContain('"headerBrandLine2"');
    expect(sql.join("\n")).toContain("VH TEAM");
    expect(sql.join("\n")).toContain("FIGHTERS");
  });

  it("down drops both columns", async () => {
    const sql = await run(migration, "down");
    expect(sql.join("\n")).toContain("DROP COLUMN IF EXISTS \"headerBrandLine1\"");
    expect(sql.join("\n")).toContain("DROP COLUMN IF EXISTS \"headerBrandLine2\"");
  });
});

describe("AssociationCoordinates1768600000000", () => {
  const migration = new AssociationCoordinates1768600000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("AssociationCoordinates1768600000000");
  });

  it("up adds association latitude and longitude numeric columns", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");
    expect(joined).toContain('ALTER TABLE "SiteSettings"');
    expect(joined).toContain('"associationLatitude" NUMERIC(10,7) NULL');
    expect(joined).toContain('"associationLongitude" NUMERIC(10,7) NULL');
  });

  it("down drops both coordinate columns", async () => {
    const sql = await run(migration, "down");
    expect(sql.join("\n")).toContain('DROP COLUMN IF EXISTS "associationLatitude"');
    expect(sql.join("\n")).toContain('DROP COLUMN IF EXISTS "associationLongitude"');
  });
});

describe("HomeClubPillars1768700000000", () => {
  const migration = new HomeClubPillars1768700000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("HomeClubPillars1768700000000");
  });

  it("up adds nullable club heading, link label and three pillar columns", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");
    expect(joined).toContain('ALTER TABLE "SiteHome"');
    expect(joined).toContain('"clubHeading" TEXT NULL');
    expect(joined).toContain('"clubLinkLabel" TEXT NULL');
    expect(joined).toContain('"clubPillar1Icon" TEXT NULL');
    expect(joined).toContain('"clubPillar1Title" TEXT NULL');
    expect(joined).toContain('"clubPillar1Text" TEXT NULL');
    expect(joined).toContain('"clubPillar2Icon" TEXT NULL');
    expect(joined).toContain('"clubPillar3Text" TEXT NULL');
    expect(sql.some((s) => /^(DELETE|UPDATE|INSERT)\b/.test(s))).toBe(false);
  });

  it("down drops the club pillar columns", async () => {
    const sql = await run(migration, "down");
    const joined = sql.join("\n");
    expect(joined).toContain('DROP COLUMN IF EXISTS "clubHeading"');
    expect(joined).toContain('DROP COLUMN IF EXISTS "clubLinkLabel"');
    expect(joined).toContain('DROP COLUMN IF EXISTS "clubPillar1Icon"');
    expect(joined).toContain('DROP COLUMN IF EXISTS "clubPillar3Text"');
  });
});

describe("PersonCareer1768800000000", () => {
  const migration = new PersonCareer1768800000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("PersonCareer1768800000000");
  });

  it("up adds Person career columns and creates milestone/credential tables with CASCADE FKs", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");

    expect(joined).toContain('ALTER TABLE "Person"');
    expect(joined).toContain('ADD COLUMN IF NOT EXISTS "cvPdfKey" TEXT NULL');
    expect(joined).toContain('ADD COLUMN IF NOT EXISTS "yearsExperience" INTEGER NULL');
    expect(joined).toContain('ADD COLUMN IF NOT EXISTS "rank" TEXT NULL');
    expect(joined).toContain('ADD COLUMN IF NOT EXISTS "foundedYear" INTEGER NULL');
    expect(joined).toContain('ADD COLUMN IF NOT EXISTS "championsSinceYear" INTEGER NULL');

    const milestone = sql.find((s) => s.startsWith('CREATE TABLE "PersonMilestone"'));
    expect(milestone).toBeDefined();
    for (const column of [
      '"id" TEXT NOT NULL',
      '"personId" TEXT NOT NULL',
      '"year" INTEGER NOT NULL',
      '"title" TEXT NOT NULL',
      '"detail" TEXT NULL',
      '"highlight" BOOLEAN NOT NULL DEFAULT false',
      '"sortOrder" INTEGER NOT NULL DEFAULT 0',
      'CONSTRAINT "PersonMilestone_pkey" PRIMARY KEY ("id")',
    ]) {
      expect(milestone).toContain(column);
    }

    const credential = sql.find((s) => s.startsWith('CREATE TABLE "PersonCredential"'));
    expect(credential).toBeDefined();
    for (const column of [
      '"id" TEXT NOT NULL',
      '"personId" TEXT NOT NULL',
      '"title" TEXT NOT NULL',
      '"issuer" TEXT NULL',
      '"year" INTEGER NULL',
      '"sortOrder" INTEGER NOT NULL DEFAULT 0',
      'CONSTRAINT "PersonCredential_pkey" PRIMARY KEY ("id")',
    ]) {
      expect(credential).toContain(column);
    }

    expect(joined).toContain(
      'CREATE INDEX "PersonMilestone_personId_idx" ON "PersonMilestone" ("personId")',
    );
    expect(joined).toContain(
      'CREATE INDEX "PersonMilestone_sortOrder_idx" ON "PersonMilestone" ("sortOrder")',
    );
    expect(joined).toContain(
      'CREATE INDEX "PersonCredential_personId_idx" ON "PersonCredential" ("personId")',
    );
    expect(joined).toContain(
      'CREATE INDEX "PersonCredential_sortOrder_idx" ON "PersonCredential" ("sortOrder")',
    );
    expect(joined).toContain('CONSTRAINT "PersonMilestone_personId_fkey"');
    expect(joined).toContain('CONSTRAINT "PersonCredential_personId_fkey"');
    expect(joined).toContain('REFERENCES "Person"("id")');
    expect(joined).toContain("ON DELETE CASCADE");
  });

  it("down drops child tables and Person career columns", async () => {
    const sql = await run(migration, "down");
    const joined = sql.join("\n");
    expect(joined).toContain('DROP TABLE IF EXISTS "PersonCredential"');
    expect(joined).toContain('DROP TABLE IF EXISTS "PersonMilestone"');
    expect(joined).toContain('DROP COLUMN IF EXISTS "cvPdfKey"');
    expect(joined).toContain('DROP COLUMN IF EXISTS "yearsExperience"');
    expect(joined).toContain('DROP COLUMN IF EXISTS "rank"');
    expect(joined).toContain('DROP COLUMN IF EXISTS "foundedYear"');
    expect(joined).toContain('DROP COLUMN IF EXISTS "championsSinceYear"');
  });

  it("is registered in the data source after HomeClubPillars", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("PersonCareer1768800000000")).toBe(
      names.indexOf("HomeClubPillars1768700000000") + 1,
    );
  });
});

describe("AssociationLogo1768900000000", () => {
  const migration = new AssociationLogo1768900000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("AssociationLogo1768900000000");
  });

  it("up adds associationLogoKey text column", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");
    expect(joined).toContain('ALTER TABLE "SiteSettings"');
    expect(joined).toContain('"associationLogoKey" TEXT NULL');
  });

  it("down drops associationLogoKey", async () => {
    const sql = await run(migration, "down");
    expect(sql.join("\n")).toContain('DROP COLUMN IF EXISTS "associationLogoKey"');
  });

  it("is registered in the data source after PersonCareer", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("AssociationLogo1768900000000")).toBe(
      names.indexOf("PersonCareer1768800000000") + 1,
    );
  });
});

describe("SmtpSettings1769100000000", () => {
  const migration = new SmtpSettings1769100000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("SmtpSettings1769100000000");
  });

  it("up creates SmtpSettings with singleton and password-parts checks", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");
    expect(joined).toContain('CREATE TABLE "SmtpSettings"');
    expect(joined).toContain(`CHECK ("id" = 'club')`);
    expect(joined).toContain("passwordCiphertext");
    expect(joined).toContain("passwordIv");
    expect(joined).toContain("passwordAuthTag");
    expect(joined).toContain('"port" <= 65535');
  });

  it("down drops SmtpSettings", async () => {
    const sql = await run(migration, "down");
    expect(sql.join("\n")).toContain('DROP TABLE IF EXISTS "SmtpSettings"');
  });

  it("is registered after FightersHeaderTitles", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("SmtpSettings1769100000000")).toBe(
      names.indexOf("FightersHeaderTitles1769000000000") + 1,
    );
  });
});

describe("GalleryAlbums1769400000000", () => {
  const migration = new GalleryAlbums1769400000000();

  /** Query runner that answers the column check and the legacy album SELECT. */
  function scripted(legacy: Array<{ album: string; count: number }> | null) {
    const calls: Array<{ sql: string; params?: unknown[] }> = [];
    const queryRunner = {
      query: async (sql: string, params?: unknown[]) => {
        const text = sql.replace(/\s+/g, " ").trim();
        calls.push({ sql: text, params });
        if (text.includes("information_schema.columns")) return legacy ? [{ "?column?": 1 }] : [];
        if (text.startsWith('SELECT "album"')) return legacy ?? [];
        return [];
      },
    } as unknown as QueryRunner;
    return { calls, queryRunner };
  }

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("GalleryAlbums1769400000000");
  });

  it("up creates the album table, the nullable albumId FK with SET NULL and drops the old column", async () => {
    const { calls, queryRunner } = scripted([]);
    await migration.up(queryRunner);
    const sql = calls.map((c) => c.sql);
    const joined = sql.join("\n");
    expect(joined).toContain('CREATE TABLE IF NOT EXISTS "GalleryAlbum"');
    expect(joined).toContain('"sortOrder" INTEGER NOT NULL DEFAULT 0');
    expect(joined).toContain('CREATE UNIQUE INDEX IF NOT EXISTS "GalleryAlbum_slug_key"');
    expect(joined).toContain('ADD COLUMN IF NOT EXISTS "albumId" TEXT NULL');
    expect(joined).toContain('"GalleryItem_albumId_idx"');
    expect(joined).toContain("ON DELETE SET NULL ON UPDATE CASCADE");
    expect(joined).toContain("WHEN duplicate_object THEN NULL");
    expect(find(sql, 'DROP COLUMN IF EXISTS "album"')).toBeGreaterThan(find(sql, 'SELECT "album"'));
  });

  it("up backfills: case variants become one album, slugs stay unique and photos are linked", async () => {
    const { calls, queryRunner } = scripted([
      { album: "Treinos", count: 3 },
      { album: "treinos ", count: 1 },
      { album: "Verão", count: 2 },
      { album: "Verao", count: 1 },
    ]);
    await migration.up(queryRunner);
    const inserts = calls.filter((c) => c.sql.startsWith('INSERT INTO "GalleryAlbum"'));
    expect(inserts.map((c) => (c.params ?? []).slice(1))).toEqual([
      ["Treinos", "treinos", 1],
      ["Verão", "verao", 2],
      ["Verao", "verao-2", 3],
    ]);
    const updates = calls.filter((c) => c.sql.startsWith('UPDATE "GalleryItem" SET "albumId"'));
    expect(updates).toHaveLength(3);
    expect(updates[0].params?.[0]).toBe(inserts[0].params?.[0]);
    expect(updates[0].params?.[1]).toEqual(["Treinos", "treinos "]);
    expect(updates[0].sql).toContain('"album" = ANY($2::text[])');
    // Links happen before the old column goes away.
    const dropAt = calls.findIndex((c) => c.sql.includes('DROP COLUMN IF EXISTS "album"'));
    expect(dropAt).toBeGreaterThan(calls.indexOf(updates[2]));
  });

  it("up is a no-op backfill when the old column is already gone", async () => {
    const { calls, queryRunner } = scripted(null);
    await migration.up(queryRunner);
    expect(calls.some((c) => c.sql.startsWith('SELECT "album"'))).toBe(false);
    expect(calls.some((c) => c.sql.includes('DROP COLUMN IF EXISTS "album"'))).toBe(false);
  });

  it("down restores the album text from the join before dropping FK, index, column and table", async () => {
    const sql = await run(migration, "down");
    const addAt = find(sql, 'ADD COLUMN IF NOT EXISTS "album" TEXT NULL');
    const fillAt = find(sql, 'SET "album" = a."name"');
    const fkAt = find(sql, 'DROP CONSTRAINT IF EXISTS "GalleryItem_albumId_fkey"');
    const idxAt = find(sql, 'DROP INDEX IF EXISTS "GalleryItem_albumId_idx"');
    const colAt = find(sql, 'DROP COLUMN IF EXISTS "albumId"');
    const tableAt = find(sql, 'DROP TABLE IF EXISTS "GalleryAlbum"');
    expect(addAt).toBeGreaterThanOrEqual(0);
    expect(fillAt).toBeGreaterThan(addAt);
    expect(fkAt).toBeGreaterThan(fillAt);
    expect(idxAt).toBeGreaterThan(fkAt);
    expect(colAt).toBeGreaterThan(idxAt);
    expect(tableAt).toBeGreaterThan(colAt);
    expect(sql.join("\n")).toContain(`DELETE FROM "ContentTranslation" WHERE "entityType" = 'gallery_album'`);
  });

  it("is registered after DynamicSiteLimits", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("GalleryAlbums1769400000000")).toBe(
      names.indexOf("DynamicSiteLimits1769300000000") + 1,
    );
  });
});

describe("PersonMilestoneOrder1769500000000", () => {
  const migration = new PersonMilestoneOrder1769500000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("PersonMilestoneOrder1769500000000");
  });

  it("up renumbers each person's milestones from the order shown until now, only where it changes", async () => {
    const sql = await run(migration, "up");
    expect(sql).toHaveLength(1);
    const text = sql[0].replace(/\s+/g, " ");
    expect(text).toContain('UPDATE "PersonMilestone"');
    expect(text).toContain('PARTITION BY "personId"');
    expect(text).toContain('ORDER BY "year" DESC, "sortOrder" ASC, "createdAt" ASC, "id" ASC');
    expect(text).toContain('- 1)::integer AS "position"');
    expect(text).toContain('"sortOrder" IS DISTINCT FROM ranked."position"');
  });

  it("down runs no statements", async () => {
    await expect(run(migration, "down")).resolves.toEqual([]);
  });

  it("is registered after GalleryAlbums", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("PersonMilestoneOrder1769500000000")).toBe(
      names.indexOf("GalleryAlbums1769400000000") + 1,
    );
  });
});
describe("DynamicSiteLimits1769300000000", () => {
  const migration = new DynamicSiteLimits1769300000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("DynamicSiteLimits1769300000000");
  });

  it("up adds limit columns with defaults and CHECKs", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");
    expect(joined).toContain('"associationBarDaysBefore" INTEGER NOT NULL DEFAULT 7');
    expect(joined).toContain('"enrollmentNotifyEmail" TEXT NULL');
    expect(joined).toContain('"scheduleNoticeDaysAhead" INTEGER NOT NULL DEFAULT 14');
    expect(joined).toContain('"homeNewsCount" INTEGER NOT NULL DEFAULT 3');
    expect(joined).toContain('"homeEventsCount" INTEGER NOT NULL DEFAULT 3');
    expect(joined).toContain('"homeFeaturedMax" INTEGER NOT NULL DEFAULT 3');
    expect(joined).toContain('"footerSponsorsMax" INTEGER NOT NULL DEFAULT 8');
    expect(joined).toContain('"appShortName" TEXT NULL');
    expect(joined).toContain("SiteSettings_associationBarDaysBefore_check");
    expect(joined).toContain("SiteSettings_footerSponsorsMax_check");
    expect(joined).toContain('char_length("appShortName") <= 12');
  });

  it("down drops CHECKs and columns", async () => {
    const sql = await run(migration, "down");
    const joined = sql.join("\n");
    expect(joined).toContain("SiteSettings_homeFeaturedMax_check");
    expect(joined).toContain('DROP COLUMN IF EXISTS "enrollmentNotifyEmail"');
    expect(joined).toContain('DROP COLUMN IF EXISTS "appShortName"');
  });

  it("is registered after HistoryFounderPerson", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("DynamicSiteLimits1769300000000")).toBe(
      names.indexOf("HistoryFounderPerson1769200000000") + 1,
    );
  });
});

describe("HistoryFounderPerson1769200000000", () => {
  const migration = new HistoryFounderPerson1769200000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("HistoryFounderPerson1769200000000");
  });

  it("up adds historyFounderPersonId with FK to Person and index", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");
    expect(joined).toContain('"historyFounderPersonId" TEXT NULL');
    expect(joined).toContain("SiteSettings_historyFounderPersonId_idx");
    expect(joined).toContain('REFERENCES "Person"("id")');
    expect(joined).toContain("ON DELETE SET NULL");
  });

  it("down drops FK, index and column", async () => {
    const sql = await run(migration, "down");
    const joined = sql.join("\n");
    expect(joined).toContain("SiteSettings_historyFounderPersonId_fkey");
    expect(joined).toContain("SiteSettings_historyFounderPersonId_idx");
    expect(joined).toContain('DROP COLUMN IF EXISTS "historyFounderPersonId"');
  });

  it("is registered after SmtpSettings", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("HistoryFounderPerson1769200000000")).toBe(
      names.indexOf("SmtpSettings1769100000000") + 1,
    );
  });

  it("backfills when exactly one coach matches the legacy name", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const statements: string[] = [];
    const queryRunner = {
      query: vi.fn(async (sql: string, params?: unknown[]) => {
        statements.push(sql.replace(/\s+/g, " ").trim());
        if (sql.includes('FROM "SiteSettings"')) {
          return [{ id: "s1", historyFounderName: "Vítor Hugo" }];
        }
        if (sql.includes('FROM "Person"')) {
          return [
            { id: "p1", name: "Ana" },
            { id: "p2", name: "Vitor Hugo" },
          ];
        }
        if (sql.includes("UPDATE") && params) {
          expect(params).toEqual(["p2", "s1"]);
        }
        return [];
      }),
    };
    await migration.up(queryRunner as never);
    expect(statements.some((s) => s.startsWith('UPDATE "SiteSettings"'))).toBe(true);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("leaves NULL and logs when homonyms or no match", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const queryRunner = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('FROM "SiteSettings"')) {
          return [
            { id: "s1", historyFounderName: "José Silva" },
            { id: "s2", historyFounderName: "Desconhecido" },
          ];
        }
        if (sql.includes('FROM "Person"')) {
          return [
            { id: "a", name: "José Silva" },
            { id: "b", name: "Jose Silva" },
          ];
        }
        return [];
      }),
    };
    await migration.up(queryRunner as never);
    expect(warn).toHaveBeenCalled();
    expect(
      (queryRunner.query.mock.calls as unknown[][]).filter((c) =>
        String(c[0]).includes('UPDATE "SiteSettings" SET "historyFounderPersonId"'),
      ),
    ).toHaveLength(0);
    warn.mockRestore();
  });
});

describe("FightersHeaderTitles1769000000000", () => {
  const migration = new FightersHeaderTitles1769000000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("FightersHeaderTitles1769000000000");
  });

  it("up adds count + label columns and a 0–999 check", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");
    expect(joined).toContain('ALTER TABLE "SiteSettings"');
    expect(joined).toContain('"fightersWorldTitlesCount" INTEGER NULL');
    expect(joined).toContain('"fightersWorldTitlesLabel" TEXT NULL');
    expect(joined).toContain('"SiteSettings_fightersWorldTitlesCount_check"');
    expect(joined).toContain('"fightersWorldTitlesCount" <= 999');
  });

  it("down drops the check and both columns", async () => {
    const sql = await run(migration, "down");
    const joined = sql.join("\n");
    expect(joined).toContain(
      'DROP CONSTRAINT IF EXISTS "SiteSettings_fightersWorldTitlesCount_check"',
    );
    expect(joined).toContain('DROP COLUMN IF EXISTS "fightersWorldTitlesCount"');
    expect(joined).toContain('DROP COLUMN IF EXISTS "fightersWorldTitlesLabel"');
  });

  it("is registered in the data source after AssociationLogo", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("FightersHeaderTitles1769000000000")).toBe(
      names.indexOf("AssociationLogo1768900000000") + 1,
    );
  });
});

describe("EmailTemplates1767000000000", () => {
  const migration = new EmailTemplates1767000000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("EmailTemplates1767000000000");
  });

  it("up creates the enum and both tables, with no rows (defaults stay in code)", async () => {
    const sql = await run(migration, "up");
    expect(sql.some((s) => /^(DROP|DELETE|UPDATE|INSERT)\b/.test(s))).toBe(false);
    expect(sql[0]).toContain(`CREATE TYPE "EmailTemplateKey" AS ENUM ('payment_receipt'`);
    const layout = sql[find(sql, 'CREATE TABLE "EmailLayout"')];
    expect(layout).toContain(`CHECK ("id" = 'club')`);
    expect(layout).toContain(`CHECK ("primaryColor" ~ '^#[0-9a-f]{6}$')`);
    expect(layout).toContain('REFERENCES "user"("id") ON DELETE SET NULL');
    const template = sql[find(sql, 'CREATE TABLE "EmailTemplate"')];
    expect(template).toContain('PRIMARY KEY ("key")');
    expect(template).toContain(`CHECK (jsonb_typeof("blocks") = 'array')`);
    expect(template).toContain(`"enabled" OR "key" IN ('payment_receipt', 'payment_receipt_grouped', 'payment_before_due', 'payment_overdue')`);
  });

  it("down drops the tables and the enum", async () => {
    expect(await run(migration, "down")).toEqual([
      'DROP TABLE IF EXISTS "EmailTemplate"',
      'DROP TABLE IF EXISTS "EmailLayout"',
      'DROP TYPE IF EXISTS "EmailTemplateKey"',
    ]);
  });
});

describe("PushSubscription1767100000000", () => {
  const migration = new PushSubscription1767100000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("PushSubscription1767100000000");
  });

  it("up creates push_subscription (unique endpoint, user FK cascade) and adds PUSH, touching no rows", async () => {
    const sql = await run(migration, "up");
    expect(sql.some((s) => /^(DROP|DELETE|UPDATE|INSERT)\b/.test(s))).toBe(false);
    const table = sql[find(sql, 'CREATE TABLE "push_subscription"')];
    for (const col of ['"userId" TEXT NOT NULL', '"endpoint" TEXT NOT NULL', '"p256dh" TEXT NOT NULL', '"auth" TEXT NOT NULL', '"userAgent" VARCHAR(300)', '"lastUsedAt" TIMESTAMP(3)']) {
      expect(table).toContain(col);
    }
    expect(table).toContain('REFERENCES "user"("id") ON DELETE CASCADE');
    expect(sql).toContain('CREATE UNIQUE INDEX "push_subscription_endpoint_key" ON "push_subscription" ("endpoint")');
    expect(sql[sql.length - 1]).toBe(`ALTER TYPE "NotificationRecipientChannel" ADD VALUE IF NOT EXISTS 'PUSH'`);
  });

  it("down removes PUSH rows before rebuilding the enum, then drops the table", async () => {
    const sql = await run(migration, "down");
    const del = find(sql, `DELETE FROM "NotificationRecipient" WHERE "channel"::text = 'PUSH'`);
    const rebuild = find(sql, `CREATE TYPE "NotificationRecipientChannel" AS ENUM ('EMAIL', 'WHATSAPP')`);
    const alter = find(sql, 'ALTER COLUMN "channel" TYPE "NotificationRecipientChannel"');
    expect(del).toBe(0);
    expect(rebuild).toBeGreaterThan(del);
    expect(alter).toBeGreaterThan(rebuild);
    expect(find(sql, 'DROP TYPE "NotificationRecipientChannel_old"')).toBeGreaterThan(alter);
    expect(sql[sql.length - 1]).toBe('DROP TABLE IF EXISTS "push_subscription"');
  });
});

describe("HomeFeaturedModalities1767200000000", () => {
  const migration = new HomeFeaturedModalities1767200000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("HomeFeaturedModalities1767200000000");
  });

  it("up only adds the flag (default false), touching no rows", async () => {
    expect(await run(migration, "up")).toEqual([
      'ALTER TABLE "Modality" ADD COLUMN IF NOT EXISTS "featuredOnHome" BOOLEAN NOT NULL DEFAULT false',
    ]);
  });

  it("down drops the column idempotently", async () => {
    expect(await run(migration, "down")).toEqual([
      'ALTER TABLE "Modality" DROP COLUMN IF EXISTS "featuredOnHome"',
    ]);
  });

  it("is registered in the data source after PushSubscription", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("HomeFeaturedModalities1767200000000")).toBe(
      names.indexOf("PushSubscription1767100000000") + 1,
    );
  });
});

describe("HomeFeaturedPeople1767300000000", () => {
  const migration = new HomeFeaturedPeople1767300000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("HomeFeaturedPeople1767300000000");
  });

  it("up adds featured, consent and modalityId (defaults false / null)", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");
    expect(joined).toContain('ALTER TABLE "Person"');
    expect(joined).toContain('ADD COLUMN IF NOT EXISTS "featuredOnHome" BOOLEAN NOT NULL DEFAULT false');
    expect(joined).toContain(
      'ADD COLUMN IF NOT EXISTS "publicationConsent" BOOLEAN NOT NULL DEFAULT false',
    );
    expect(joined).toContain('ADD COLUMN IF NOT EXISTS "modalityId" TEXT NULL');
    expect(joined).toContain('ADD CONSTRAINT "Person_modalityId_fkey"');
    expect(joined).toContain('CREATE INDEX IF NOT EXISTS "Person_modalityId_idx"');
  });

  it("down drops the index, FK and columns idempotently", async () => {
    const sql = await run(migration, "down");
    expect(sql[0]).toContain('DROP INDEX IF EXISTS "Person_modalityId_idx"');
    expect(sql[1]).toContain('DROP CONSTRAINT IF EXISTS "Person_modalityId_fkey"');
    expect(sql[2]).toContain('DROP COLUMN IF EXISTS "modalityId"');
    expect(sql[2]).toContain('DROP COLUMN IF EXISTS "publicationConsent"');
    expect(sql[2]).toContain('DROP COLUMN IF EXISTS "featuredOnHome"');
  });

  it("is registered in the data source after HomeFeaturedModalities", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("HomeFeaturedPeople1767300000000")).toBe(
      names.indexOf("HomeFeaturedModalities1767200000000") + 1,
    );
  });
});

describe("PersonModalities1767400000000", () => {
  const migration = new PersonModalities1767400000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("PersonModalities1767400000000");
  });

  it("up creates PersonModality with unique pair and copies Person.modalityId", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");
    expect(joined).toContain('CREATE TABLE "PersonModality"');
    expect(joined).toContain('CONSTRAINT "PersonModality_personId_modalityId_key" UNIQUE ("personId", "modalityId")');
    expect(joined).toContain('ON DELETE CASCADE');
    expect(joined).toContain('ON DELETE RESTRICT');
    expect(joined).toContain('INSERT INTO "PersonModality"');
    expect(joined).toContain('FROM "Person" p');
    expect(joined).toContain('WHERE p."modalityId" IS NOT NULL');
  });

  it("down restores principal from join (prefer Person.modalityId) then drops the table", async () => {
    const sql = await run(migration, "down");
    const joined = sql.join("\n");
    expect(joined).toContain('UPDATE "Person"');
    expect(joined).toContain('FROM "PersonModality"');
    expect(joined).toContain("COALESCE");
    expect(joined).toContain('pm."modalityId" = p."modalityId"');
    expect(joined).toContain('ORDER BY pm."modalityId"');
    expect(joined).toContain('DROP TABLE IF EXISTS "PersonModality"');
  });

  it("is registered in the data source after HomeFeaturedPeople", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("PersonModalities1767400000000")).toBe(
      names.indexOf("HomeFeaturedPeople1767300000000") + 1,
    );
  });
});

describe("TrainingSlotModalities1767500000000", () => {
  const migration = new TrainingSlotModalities1767500000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("TrainingSlotModalities1767500000000");
  });

  it("up creates TrainingSlotModality with unique pair and copies modalityId", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");
    expect(joined).toContain('CREATE TABLE "TrainingSlotModality"');
    expect(joined).toContain(
      'CONSTRAINT "TrainingSlotModality_slotId_modalityId_key" UNIQUE ("slotId", "modalityId")',
    );
    expect(joined).toContain("ON DELETE CASCADE");
    expect(joined).toContain("ON DELETE RESTRICT");
    expect(joined).toContain('INSERT INTO "TrainingSlotModality"');
    expect(joined).toContain('FROM "TrainingSlot" ts');
    expect(joined).toContain('WHERE ts."modalityId" IS NOT NULL');
  });

  it("down restores empty modalityId by lowest Modality.order then name", async () => {
    const sql = await run(migration, "down");
    const joined = sql.join("\n");
    expect(joined).toContain('UPDATE "TrainingSlot"');
    expect(joined).toContain('FROM "TrainingSlotModality"');
    expect(joined).toContain('INNER JOIN "Modality" m');
    expect(joined).toContain('m."order" ASC');
    expect(joined).toContain('m."name" ASC');
    expect(joined).toContain('DROP TABLE IF EXISTS "TrainingSlotModality"');
  });

  it("is registered in the data source after PersonModalities", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("TrainingSlotModalities1767500000000")).toBe(
      names.indexOf("PersonModalities1767400000000") + 1,
    );
  });
});

describe("EmailLayoutAppearance1767600000000", () => {
  const migration = new EmailLayoutAppearance1767600000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("EmailLayoutAppearance1767600000000");
  });

  it("up adds appearance columns with checks, touching no rows", async () => {
    const sql = await run(migration, "up");
    expect(sql.some((s) => /^(DROP|DELETE|UPDATE|INSERT)\b/.test(s))).toBe(false);
    const joined = sql.join("\n");
    expect(joined).toContain(`"theme" TEXT NOT NULL DEFAULT 'light'`);
    expect(joined).toContain(`CHECK ("theme" IN ('light', 'dark'))`);
    expect(joined).toContain(`CHECK ("logoPosition" IN ('left', 'center', 'right'))`);
    expect(joined).toContain(`CHECK ("logoSize" IN ('small', 'medium', 'large'))`);
    expect(joined).toContain(`CHECK ("textAlign" IN ('left', 'center'))`);
    expect(joined).toContain("Cumprimentos");
    expect(joined).toContain("VH Team Fighters");
  });

  it("down drops constraints then columns", async () => {
    const sql = await run(migration, "down");
    expect(sql[0]).toContain("DROP CONSTRAINT IF EXISTS");
    expect(sql[sql.length - 1]).toContain('DROP COLUMN IF EXISTS "theme"');
  });

  it("is registered in the data source after TrainingSlotModalities", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("EmailLayoutAppearance1767600000000")).toBe(
      names.indexOf("TrainingSlotModalities1767500000000") + 1,
    );
  });
});

describe("PresidentRole1767700000000", () => {
  const migration = new PresidentRole1767700000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("PresidentRole1767700000000");
  });

  it("up only adds PRESIDENT to UserRole (index is a separate migration)", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");

    expect(joined).toContain(`ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'PRESIDENT'`);
    expect(joined).not.toContain("User_role_president_unique");
  });

  it("down does not drop the enum type", async () => {
    const sql = await run(migration, "down");
    expect(sql.join("\n")).not.toContain("DROP TYPE");
  });

  it("is registered in the data source after EmailLayoutAppearance", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("PresidentRole1767700000000")).toBe(
      names.indexOf("EmailLayoutAppearance1767600000000") + 1,
    );
  });
});

describe("PresidentUnique1767710000000", () => {
  const migration = new PresidentUnique1767710000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("PresidentUnique1767710000000");
  });

  it("up creates the partial unique index on user.role", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");

    expect(joined).toContain('CREATE UNIQUE INDEX IF NOT EXISTS "User_role_president_unique" ON "user" ("role")');
    expect(joined).toContain("WHERE role = 'PRESIDENT'");
  });

  it("down demotes PRESIDENT users to ADMIN and drops the index", async () => {
    const sql = await run(migration, "down");
    const joined = sql.join("\n");

    expect(joined).toContain(`UPDATE "user" SET role = 'ADMIN' WHERE role = 'PRESIDENT'`);
    expect(joined).toContain('DROP INDEX IF EXISTS "User_role_president_unique"');
  });

  it("is registered after PresidentRole", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("PresidentUnique1767710000000")).toBe(
      names.indexOf("PresidentRole1767700000000") + 1,
    );
  });
});

describe("CustomPage1767900000000", () => {
  const migration = new CustomPage1767900000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("CustomPage1767900000000");
  });

  it("up creates CustomPage with slug uniqueness, status check and jsonb blocks", async () => {
    const sql = await run(migration, "up");
    const create = sql.find((s) => s.startsWith('CREATE TABLE "CustomPage"'));
    expect(create).toBeDefined();
    for (const fragment of [
      '"id" UUID NOT NULL DEFAULT gen_random_uuid()',
      '"slug" VARCHAR(120) NOT NULL',
      `"status" VARCHAR(20) NOT NULL DEFAULT 'DRAFT'`,
      '"publishedAt" TIMESTAMPTZ',
      '"title" VARCHAR(160) NOT NULL',
      '"intro" TEXT',
      '"seoTitle" VARCHAR(160)',
      '"seoDescription" VARCHAR(320)',
      `"blocks" JSONB NOT NULL DEFAULT '[]'::jsonb`,
      '"createdAt" TIMESTAMPTZ NOT NULL',
      '"updatedAt" TIMESTAMPTZ NOT NULL',
      'CONSTRAINT "CustomPage_pkey" PRIMARY KEY ("id")',
      'CONSTRAINT "CustomPage_slug_key" UNIQUE ("slug")',
      `CONSTRAINT "CustomPage_status_check" CHECK ("status" IN ('DRAFT', 'PUBLISHED'))`,
      `CONSTRAINT "CustomPage_blocks_array_check" CHECK (jsonb_typeof("blocks") = 'array')`,
    ]) {
      expect(create).toContain(fragment);
    }
    expect(sql.join("\n")).toContain(
      'CREATE INDEX "CustomPage_status_updatedAt_idx" ON "CustomPage" ("status", "updatedAt" DESC)',
    );
  });

  it("down drops the index and table", async () => {
    const sql = await run(migration, "down");
    expect(sql.join("\n")).toContain('DROP INDEX IF EXISTS "CustomPage_status_updatedAt_idx"');
    expect(sql.join("\n")).toContain('DROP TABLE IF EXISTS "CustomPage"');
  });

  it("is registered in the data source after ScheduleException", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names).toContain("CustomPage1767900000000");
    expect(names.indexOf("CustomPage1767900000000")).toBe(
      names.indexOf("ScheduleException1767800000000") + 1,
    );
  });
});

describe("AssociationPostCategoryVarchar1768100000000", () => {
  const migration = new AssociationPostCategoryVarchar1768100000000();

  it("up converts AssociationPost.category to nullable varchar", async () => {
    const sql = (await run(migration, "up")).join("\n");
    expect(sql).toContain('ALTER COLUMN "category" TYPE VARCHAR(80)');
    expect(sql).toContain('ALTER COLUMN "category" DROP NOT NULL');
    expect(sql).toContain('DROP TYPE IF EXISTS "AssociationPostCategory"');
  });

  it("is registered after Graduations", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names).toContain("AssociationPostCategoryVarchar1768100000000");
    expect(names.indexOf("AssociationPostCategoryVarchar1768100000000")).toBe(
      names.indexOf("Graduations1768000000000") + 1,
    );
  });
});

describe("Graduations1768000000000", () => {
  const migration = new Graduations1768000000000();

  it("up creates the four graduation tables with FKs and checks", async () => {
    const sql = (await run(migration, "up")).join("\n");
    expect(sql).toContain('CREATE TABLE "GraduationRank"');
    expect(sql).toContain('CREATE TABLE "MemberGraduation"');
    expect(sql).toContain('CREATE TABLE "GraduationSession"');
    expect(sql).toContain('CREATE TABLE "GraduationSessionCandidate"');
    expect(sql).toContain(
      'CREATE INDEX "GraduationRank_modalityId_sortOrder_idx" ON "GraduationRank" ("modalityId", "sortOrder")',
    );
    expect(sql).toContain('CONSTRAINT "MemberGraduation_memberId_modalityId_key" UNIQUE');
    expect(sql).toContain(
      `CONSTRAINT "GraduationSession_status_check" CHECK ("status" IN ('DRAFT', 'NOTIFIED', 'COMPLETED'))`,
    );
    expect(sql).toContain(
      `CONSTRAINT "GraduationSessionCandidate_outcome_check" CHECK ("outcome" IN ('PENDING', 'PASSED', 'FAILED', 'ABSENT'))`,
    );
    expect(sql).toContain('REFERENCES "GraduationRank"("id") ON DELETE SET NULL');
    expect(sql).toContain('REFERENCES "GraduationSession"("id") ON DELETE CASCADE');
  });

  it("down drops candidates, sessions, member rows and ranks", async () => {
    const sql = (await run(migration, "down")).join("\n");
    expect(sql).toContain('DROP TABLE IF EXISTS "GraduationSessionCandidate"');
    expect(sql).toContain('DROP TABLE IF EXISTS "GraduationSession"');
    expect(sql).toContain('DROP TABLE IF EXISTS "MemberGraduation"');
    expect(sql).toContain('DROP TABLE IF EXISTS "GraduationRank"');
  });

  it("is registered in the data source after CustomPage", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names).toContain("Graduations1768000000000");
    expect(names.indexOf("Graduations1768000000000")).toBe(
      names.indexOf("CustomPage1767900000000") + 1,
    );
  });
});

describe("BillingRules1768300000000", () => {
  const migration = new BillingRules1768300000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("BillingRules1768300000000");
  });

  it("up adds billing rule columns and checks", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");
    expect(joined).toContain(`"monthlyDueDay"`);
    expect(joined).toContain(`"monthlyGenerateDay"`);
    expect(joined).toContain(`"graceDaysBeforeOverdue"`);
    expect(joined).toContain(`"daysBeforeDueReminder"`);
    expect(joined).toContain(`"daysAfterOverdueReminder"`);
    expect(joined).toContain(`"paymentInstructions"`);
  });

  it("is registered in the data source after AthleteWelcomeEmail", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names).toContain("BillingRules1768300000000");
    expect(names.indexOf("BillingRules1768300000000")).toBe(
      names.indexOf("AthleteWelcomeEmail1768200000000") + 1,
    );
  });
});

describe("AthleteWelcomeEmail1768200000000", () => {
  const migration = new AthleteWelcomeEmail1768200000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("AthleteWelcomeEmail1768200000000");
  });

  it("up adds athlete_welcome to EmailTemplateKey and widens the optional enabled check", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");
    expect(joined).toContain(`ALTER TYPE "EmailTemplateKey" ADD VALUE IF NOT EXISTS 'athlete_welcome'`);
    expect(joined).toContain(`DROP CONSTRAINT IF EXISTS "EmailTemplate_enabled_optional_check"`);
    expect(joined).toContain(`'athlete_welcome'`);
  });

  it("is registered in the data source after AssociationPostCategoryVarchar", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names).toContain("AthleteWelcomeEmail1768200000000");
    expect(names.indexOf("AthleteWelcomeEmail1768200000000")).toBe(
      names.indexOf("AssociationPostCategoryVarchar1768100000000") + 1,
    );
  });
});

describe("TwoFactorEmailCode1770200000000", () => {
  const migration = new TwoFactorEmailCode1770200000000();

  it("has a name matching its timestamp and runs outside a transaction (ADD VALUE)", () => {
    expect(migration.name).toBe("TwoFactorEmailCode1770200000000");
    expect(migration.transaction).toBe(false);
  });

  it("up adds two_factor_code to EmailTemplateKey and leaves the optional check alone (required email)", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");
    expect(joined).toContain(`ALTER TYPE "EmailTemplateKey" ADD VALUE IF NOT EXISTS 'two_factor_code'`);
    expect(joined).not.toContain("EmailTemplate_enabled_optional_check");
  });

  it("is registered after MemberLeftAt", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const names = ((createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>).map((m) => m.name);
    expect(names.indexOf("TwoFactorEmailCode1770200000000")).toBe(names.indexOf("MemberLeftAt1770100000000") + 1);
  });
});

describe("AssistantSqlViews1769600000000", () => {
  const migration = new AssistantSqlViews1769600000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("AssistantSqlViews1769600000000");
  });

  it("up creates NOLOGIN roles, both schemas and every view as a security barrier", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");
    for (const role of Object.values(ASSISTANT_ROLES)) {
      expect(joined).toContain(role);
    }
    expect(joined).toContain("NOLOGIN");
    expect(joined).not.toMatch(/PASSWORD/i);
    expect(joined).toContain('CREATE SCHEMA IF NOT EXISTS "assistant_admin"');
    expect(joined).toContain('CREATE SCHEMA IF NOT EXISTS "assistant_public"');
    for (const view of Object.keys(ASSISTANT_ADMIN_VIEW_SQL)) {
      expect(joined).toContain(`CREATE VIEW "assistant_admin"."${view}" WITH (security_barrier = true)`);
    }
    for (const view of Object.keys(ASSISTANT_PUBLIC_VIEW_SQL)) {
      expect(joined).toContain(`CREATE VIEW "assistant_public"."${view}" WITH (security_barrier = true)`);
    }
  });

  it("up grants SELECT on views only, and the content-only role never gets money views", async () => {
    const sql = await run(migration, "up");
    const grants = sql.filter((s) => /^\s*GRANT SELECT/.test(s)).join("\n");
    expect(grants).not.toMatch(/ON "?public"?\./);
    expect(grants).not.toMatch(/INSERT|UPDATE|DELETE/);
    const editorGrants = sql.filter((s) => s.includes("GRANT SELECT") && s.includes("vh_assistant_editor")).join("\n");
    for (const view of ASSISTANT_EDITOR_VIEWS) expect(editorGrants).toContain(`"assistant_admin"."${view}"`);
    for (const view of ["cobrancas", "pagamentos", "atletas", "inscricoes", "utilizadores"]) {
      expect(editorGrants).not.toContain(`"assistant_admin"."${view}"`);
    }
    const publicGrants = sql.filter((s) => s.includes("GRANT SELECT") && s.includes("vh_assistant_public")).join("\n");
    expect(publicGrants).not.toContain('"assistant_admin".');
  });

  it("up creates the per-scope table and seeds it without sensitive columns", async () => {
    const joined = (await run(migration, "up")).join("\n");
    expect(joined).toContain('CREATE TABLE "AssistantSqlScopeView"');
    expect(joined).toContain('PRIMARY KEY ("scope", "viewName")');
    expect(joined).toContain('INSERT INTO "AssistantSqlScopeView"');
    expect(ASSISTANT_SENSITIVE_COLUMNS.atletas).toContain("nif");
    expect(Object.keys(ASSISTANT_SENSITIVE_COLUMNS).every((v) => v in ASSISTANT_ADMIN_VIEW_SQL)).toBe(true);
  });

  it("no view reads a credential", () => {
    const all = [...Object.values(ASSISTANT_ADMIN_VIEW_SQL), ...Object.values(ASSISTANT_PUBLIC_VIEW_SQL)].join("\n");
    expect(all).not.toMatch(/password|token|secret|Ciphertext/i);
  });

  it("down drops the table, both schemas and the roles", async () => {
    const joined = (await run(migration, "down")).join("\n");
    expect(joined).toContain('DROP TABLE IF EXISTS "AssistantSqlScopeView"');
    expect(joined).toContain('DROP SCHEMA IF EXISTS "assistant_admin" CASCADE');
    expect(joined).toContain('DROP SCHEMA IF EXISTS "assistant_public" CASCADE');
    expect(joined).toContain("DROP ROLE");
  });

  it("is registered after PersonMilestoneOrder", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("AssistantSqlViews1769600000000")).toBe(
      names.indexOf("PersonMilestoneOrder1769500000000") + 1,
    );
  });
});

describe("PublicPush1770300000000", () => {
  const migration = new PublicPush1770300000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("PublicPush1770300000000");
  });

  it("up only creates the two tables and their unique keys, touching no rows", async () => {
    const sql = await run(migration, "up");
    expect(sql.some((s) => /^\s*(DROP|DELETE|UPDATE|INSERT|ALTER)\b/.test(s))).toBe(false);
    const subscription = sql[find(sql, 'CREATE TABLE "public_push_subscription"')];
    for (const column of ['"endpoint" TEXT NOT NULL', '"events" BOOLEAN', '"news" BOOLEAN', '"association" BOOLEAN', '"locale" VARCHAR(5)']) {
      expect(subscription).toContain(column);
    }
    // No account, no personal data: nothing ties a visitor's browser to a person.
    expect(subscription).not.toMatch(/userId|email|phone|userAgent/);
    expect(sql[find(sql, "public_push_subscription_endpoint_key")]).toContain("UNIQUE");
    expect(sql[find(sql, 'CREATE TABLE "public_push_delivery"')]).toContain('"contentId" TEXT NOT NULL');
    expect(sql[find(sql, "public_push_delivery_kind_contentId_key")]).toContain('UNIQUE INDEX');
    expect(sql[find(sql, "public_push_delivery_kind_contentId_key")]).toContain('("kind", "contentId")');
  });

  it("down drops both tables", async () => {
    const joined = (await run(migration, "down")).join("\n");
    expect(joined).toContain('DROP TABLE IF EXISTS "public_push_delivery"');
    expect(joined).toContain('DROP TABLE IF EXISTS "public_push_subscription"');
  });

  it("is registered after TwoFactorEmailCode", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("PublicPush1770300000000")).toBe(
      names.indexOf("TwoFactorEmailCode1770200000000") + 1,
    );
  });
});

describe("GalleryVideo1770400000000", () => {
  const migration = new GalleryVideo1770400000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("GalleryVideo1770400000000");
  });

  it("up only adds the nullable videoKey column", async () => {
    const sql = await run(migration, "up");
    expect(sql).toHaveLength(1);
    expect(sql[0]).toContain(`ALTER TABLE "GalleryItem" ADD COLUMN IF NOT EXISTS "videoKey" TEXT`);
    expect(sql[0]).not.toMatch(/NOT NULL|UPDATE|DELETE|DROP/);
  });

  it("down removes the column", async () => {
    expect((await run(migration, "down")).join("\n")).toContain(`DROP COLUMN IF EXISTS "videoKey"`);
  });

  it("is registered after PublicPush", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("GalleryVideo1770400000000")).toBe(names.indexOf("PublicPush1770300000000") + 1);
  });
});

describe("LoginImage1770500000000", () => {
  const migration = new LoginImage1770500000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("LoginImage1770500000000");
  });

  it("up only adds the nullable loginImageKey column", async () => {
    const sql = await run(migration, "up");
    expect(sql).toHaveLength(1);
    expect(sql[0]).toContain(`ALTER TABLE "SiteHome" ADD COLUMN IF NOT EXISTS "loginImageKey" TEXT`);
    expect(sql[0]).not.toMatch(/NOT NULL|UPDATE|DELETE|DROP/);
  });

  it("down removes the column", async () => {
    expect((await run(migration, "down")).join("\n")).toContain(`DROP COLUMN IF EXISTS "loginImageKey"`);
  });

  it("is registered right after GalleryVideo", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("LoginImage1770500000000")).toBe(names.indexOf("GalleryVideo1770400000000") + 1);
  });
});

describe("GalleryAlbumCover1770600000000", () => {
  const migration = new GalleryAlbumCover1770600000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("GalleryAlbumCover1770600000000");
  });

  it("up only adds the nullable coverItemId column and its foreign key", async () => {
    const sql = (await run(migration, "up")).join("\n");
    expect(sql).toContain(`ALTER TABLE "GalleryAlbum" ADD COLUMN IF NOT EXISTS "coverItemId" TEXT NULL`);
    expect(sql).toMatch(/FOREIGN KEY \("coverItemId"\) REFERENCES "GalleryItem"\("id"\)\s+ON DELETE SET NULL/);
    expect(sql).not.toMatch(/NOT NULL|UPDATE "|DELETE FROM|DROP/);
  });

  it("down removes the foreign key and the column", async () => {
    const sql = (await run(migration, "down")).join("\n");
    expect(sql).toContain(`DROP CONSTRAINT IF EXISTS "GalleryAlbum_coverItemId_fkey"`);
    expect(sql).toContain(`DROP COLUMN IF EXISTS "coverItemId"`);
  });

  it("is registered right after LoginImage", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("GalleryAlbumCover1770600000000")).toBe(names.indexOf("LoginImage1770500000000") + 1);
  });
});

describe("GalleryAlbumCategory1770700000000", () => {
  const migration = new GalleryAlbumCategory1770700000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("GalleryAlbumCategory1770700000000");
  });

  it("up only adds the nullable category column with a CHECK on the shared list", async () => {
    const sql = (await run(migration, "up")).join("\n");
    expect(sql).toContain(`ALTER TABLE "GalleryAlbum" ADD COLUMN IF NOT EXISTS "category" TEXT NULL`);
    for (const value of GALLERY_ALBUM_CATEGORIES) expect(sql).toContain(`'${value}'`);
    expect(sql).not.toMatch(/NOT NULL|UPDATE "|DELETE FROM|DROP/);
  });

  it("down removes the CHECK and the column", async () => {
    const sql = (await run(migration, "down")).join("\n");
    expect(sql).toContain(`DROP CONSTRAINT IF EXISTS "GalleryAlbum_category_check"`);
    expect(sql).toContain(`DROP COLUMN IF EXISTS "category"`);
  });

  it("is registered right after GalleryAlbumCover", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("GalleryAlbumCategory1770700000000")).toBe(names.indexOf("GalleryAlbumCover1770600000000") + 1);
  });
});

describe("ModalityCategory1770800000000", () => {
  const migration = new ModalityCategory1770800000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("ModalityCategory1770800000000");
  });

  it("up only adds the nullable category column with a CHECK on the shared list", async () => {
    const sql = (await run(migration, "up")).join("\n");
    expect(sql).toContain(`ALTER TABLE "Modality" ADD COLUMN IF NOT EXISTS "category" TEXT NULL`);
    for (const value of MODALITY_CATEGORIES) expect(sql).toContain(`'${value}'`);
    expect(sql).not.toMatch(/NOT NULL|UPDATE "|DELETE FROM|DROP/);
  });

  it("down removes the CHECK and the column", async () => {
    const sql = (await run(migration, "down")).join("\n");
    expect(sql).toContain(`DROP CONSTRAINT IF EXISTS "Modality_category_check"`);
    expect(sql).toContain(`DROP COLUMN IF EXISTS "category"`);
  });

  it("is registered right after GalleryAlbumCategory", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("ModalityCategory1770800000000")).toBe(names.indexOf("GalleryAlbumCategory1770700000000") + 1);
  });
});

describe("HistoryLeadership1770900000000", () => {
  const migration = new HistoryLeadership1770900000000();
  const textColumns = [
    "leadershipTitle",
    "leadershipIntro",
    "presidentName",
    "presidentRoleLabel",
    "presidentQuote",
    "presidentPhotoKey",
    "founderBlurb",
  ];

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("HistoryLeadership1770900000000");
  });

  it("up only adds SiteSettings columns: two booleans with a default and nullable texts", async () => {
    const sql = await run(migration, "up");
    expect(sql).toHaveLength(9);
    for (const statement of sql) {
      expect(statement).toMatch(/^ALTER TABLE "SiteSettings" ADD COLUMN IF NOT EXISTS /);
      expect(statement).not.toMatch(/UPDATE|DELETE|DROP|RENAME/);
    }
    const joined = sql.join("\n");
    expect(joined).toContain(`"leadershipEnabled" BOOLEAN NOT NULL DEFAULT false`);
    expect(joined).toContain(`"leadershipShowFounder" BOOLEAN NOT NULL DEFAULT true`);
    for (const column of textColumns) expect(joined).toContain(`"${column}" TEXT NULL`);
  });

  it("down removes every added column and nothing else", async () => {
    const sql = await run(migration, "down");
    expect(sql).toHaveLength(9);
    const joined = sql.join("\n");
    for (const column of [...textColumns, "leadershipEnabled", "leadershipShowFounder"]) {
      expect(joined).toContain(`DROP COLUMN IF EXISTS "${column}"`);
    }
    expect(joined).not.toMatch(/DROP TABLE|historyFounder/);
  });

  it("is registered after ModalityCategory", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("HistoryLeadership1770900000000")).toBe(names.indexOf("ModalityCategory1770800000000") + 1);
  });
});

describe("AssociationMenu1771000000000", () => {
  const migration = new AssociationMenu1771000000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("AssociationMenu1771000000000");
  });

  it("up creates both tables, their indexes, the cascade FK and the off module flag", async () => {
    const sql = await run(migration, "up");
    const joined = sql.join("\n");
    expect(joined).toContain('CREATE TABLE IF NOT EXISTS "AssociationMenuCategory"');
    expect(joined).toContain('CREATE TABLE IF NOT EXISTS "AssociationMenuItem"');
    expect(joined).toContain('"AssociationMenuCategory_slug_key" ON "AssociationMenuCategory" ("slug")');
    expect(joined).toContain('CHECK ("priceCents" >= 0)');
    expect(joined).toContain('REFERENCES "AssociationMenuCategory"("id") ON DELETE CASCADE');
    expect(joined).toContain('"AssociationMenuItem_categoryId_sortOrder_idx" ON "AssociationMenuItem" ("categoryId", "sortOrder")');
    expect(joined).toContain('"AssociationMenuItem_available_idx" ON "AssociationMenuItem" ("available")');
    expect(joined).toContain("VALUES ('association_menu', false, CURRENT_TIMESTAMP) ON CONFLICT (\"key\") DO NOTHING");
    expect(find(sql, '"AssociationMenuCategory" (')).toBeLessThan(find(sql, '"AssociationMenuItem" ('));
    for (const statement of sql) expect(statement).not.toMatch(/DROP |DELETE FROM|^UPDATE|RENAME/);
  });

  it("down removes the flag row and drops the item table before the category table", async () => {
    const sql = await run(migration, "down");
    expect(sql).toEqual([
      `DELETE FROM "ModuleFlag" WHERE "key" = 'association_menu'`,
      'DROP TABLE IF EXISTS "AssociationMenuItem"',
      'DROP TABLE IF EXISTS "AssociationMenuCategory"',
    ]);
  });

  it("is registered after HistoryLeadership", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("AssociationMenu1771000000000")).toBe(names.indexOf("HistoryLeadership1770900000000") + 1);
  });
});

describe("BillingReminderSendTime1771100000000", () => {
  const migration = new BillingReminderSendTime1771100000000();

  it("has a name matching its timestamp", () => {
    expect(migration.name).toBe("BillingReminderSendTime1771100000000");
  });

  it("up adds the send time with the 09:00 default, additively", async () => {
    expect(await run(migration, "up")).toEqual([
      `ALTER TABLE "BillingSettings" ADD COLUMN IF NOT EXISTS "reminderSendTime" varchar(5) NOT NULL DEFAULT '09:00'`,
    ]);
  });

  it("down drops the column", async () => {
    expect(await run(migration, "down")).toEqual([`ALTER TABLE "BillingSettings" DROP COLUMN IF EXISTS "reminderSendTime"`]);
  });

  it("is registered last, after AssociationMenu", async () => {
    const { createTypeOrmOptions } = await import("../typeorm.config");
    const list = (createTypeOrmOptions().migrations ?? []) as Array<{ name: string }>;
    const names = list.map((m) => m.name);
    expect(names.indexOf("BillingReminderSendTime1771100000000")).toBe(names.indexOf("AssociationMenu1771000000000") + 1);
    expect(names.at(-1)).toBe("BillingReminderSendTime1771100000000");
  });
});
