import { describe, expect, it, vi } from "vitest";
import type { MigrationInterface, QueryRunner } from "typeorm";
import { ClubHistory1765400000000 } from "./1765400000000-ClubHistory";
import { HomeSections1765500000000 } from "./1765500000000-HomeSections";
import { ContentTranslations1765600000000 } from "./1765600000000-ContentTranslations";
import { ContentTranslationUpdatedByFk1765700000000 } from "./1765700000000-ContentTranslationUpdatedByFk";
import { PaymentChargeMemberFk1765800000000 } from "./1765800000000-PaymentChargeMemberFk";
import { TrainingSlotModalityCanonical1765900000000 } from "./1765900000000-TrainingSlotModalityCanonical";
import { HeroImagePosition1766000000000 } from "./1766000000000-HeroImagePosition";
import { UserActive1766100000000 } from "./1766100000000-UserActive";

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
