import "reflect-metadata";
import { config as loadEnv } from "dotenv";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DataSource } from "typeorm";
import { createTypeOrmOptions } from "@vh/database";

for (const path of [
  resolve(process.cwd(), "../../.env"),
  resolve(process.cwd(), "../database/.env"),
  resolve(process.cwd(), ".env"),
]) {
  if (existsSync(path)) loadEnv({ path });
}

const SOURCE_URL = process.env.DATABASE_URL ?? "";
const TEST_DB = "vh_email_templates_test";

function rewriteDatabase(url: string, dbName: string): string {
  const withDb = url.replace(/\/([^/?]+)(\?|$)/, `/${dbName}$2`);
  return withDb.replace(/@(localhost|::1)(?=[:/])/i, "@127.0.0.1");
}

async function canReachPostgres(): Promise<boolean> {
  if (!SOURCE_URL) return false;
  const probe = new DataSource({ type: "postgres", url: rewriteDatabase(SOURCE_URL, "postgres"), logging: false });
  try {
    await probe.initialize();
    await probe.destroy();
    return true;
  } catch {
    return false;
  }
}

/** EmailLayout / EmailTemplate on a fresh database: single layout row, colour format, optional-only disable, down → up. */
describe("EmailTemplates migration against Postgres", () => {
  let admin: DataSource;
  let ds: DataSource;
  let available = false;

  beforeAll(async () => {
    available = await canReachPostgres();
    if (!available) {
      if (process.env.CI || SOURCE_URL) {
        throw new Error(
          "Postgres inacessível: os testes dos modelos de email não podem ser ignorados quando DATABASE_URL ou CI estão definidos.",
        );
      }
      return;
    }
    admin = new DataSource({ type: "postgres", url: rewriteDatabase(SOURCE_URL, "postgres"), logging: false });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE)`);
    await admin.query(`CREATE DATABASE "${TEST_DB}"`);
    ds = new DataSource(
      createTypeOrmOptions({ url: rewriteDatabase(SOURCE_URL, TEST_DB), logging: false, migrationsRun: false }) as never,
    );
    await ds.initialize();
    await ds.runMigrations({ transaction: "each" });
    await ds.query(
      `INSERT INTO "user" ("id","name","email","emailVerified","createdAt","updatedAt") VALUES ('u1','Admin','admin@example.com',true,now(),now())`,
    );
  }, 120_000);

  afterAll(async () => {
    if (!available) return;
    await ds?.destroy();
    await admin.query(`DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE)`);
    await admin.destroy();
  }, 60_000);

  it("starts empty: defaults live in code", async () => {
    if (!available) return;
    expect(await ds.query(`SELECT 1 FROM "EmailLayout"`)).toHaveLength(0);
    expect(await ds.query(`SELECT 1 FROM "EmailTemplate"`)).toHaveLength(0);
  });

  it("keeps a single layout row with a #rrggbb colour", async () => {
    if (!available) return;
    await ds.query(`INSERT INTO "EmailLayout" ("primaryColor","updatedByUserId") VALUES ('#b01020','u1')`);
    await expect(
      ds.query(`INSERT INTO "EmailLayout" ("id","primaryColor") VALUES ('outro','#b01020')`),
    ).rejects.toThrow(/EmailLayout_single_row_check/);
    await expect(ds.query(`UPDATE "EmailLayout" SET "primaryColor" = 'red'`)).rejects.toThrow(
      /EmailLayout_primaryColor_check/,
    );
  });

  it("stores blocks as an array and only lets payment emails be disabled", async () => {
    if (!available) return;
    await ds.query(
      `INSERT INTO "EmailTemplate" ("key","subject","blocks","enabled","updatedByUserId") VALUES ('payment_overdue','Atraso','[{"type":"paragraph","text":"Olá {nome}"}]'::jsonb,false,'u1')`,
    );
    await expect(
      ds.query(`INSERT INTO "EmailTemplate" ("key","subject","blocks","enabled") VALUES ('password_reset','x','[]'::jsonb,false)`),
    ).rejects.toThrow(/EmailTemplate_enabled_optional_check/);
    await expect(
      ds.query(`INSERT INTO "EmailTemplate" ("key","subject","blocks") VALUES ('notification','x','{}'::jsonb)`),
    ).rejects.toThrow(/EmailTemplate_blocks_array_check/);
    await expect(
      ds.query(`INSERT INTO "EmailTemplate" ("key","subject","blocks") VALUES ('desconhecido','x','[]'::jsonb)`),
    ).rejects.toThrow(/invalid input value for enum/);
  });

  it("keeps the content when the editor's account is deleted", async () => {
    if (!available) return;
    await ds.query(`DELETE FROM "user" WHERE id = 'u1'`);
    const [layout] = await ds.query(`SELECT "updatedByUserId" FROM "EmailLayout"`);
    const [template] = await ds.query(`SELECT "updatedByUserId", "subject" FROM "EmailTemplate"`);
    expect(layout.updatedByUserId).toBeNull();
    expect(template).toEqual({ updatedByUserId: null, subject: "Atraso" });
  });

  it("down drops the tables and the enum; up recreates them", async () => {
    if (!available) return;
    // Bounded by the registered migrations so new ones never cut the loop short.
    for (let i = 0; i < ds.migrations.length; i += 1) {
      const present = await ds.query(`SELECT 1 FROM pg_type WHERE typname = 'EmailTemplateKey'`);
      if (!present.length) break;
      await ds.undoLastMigration({ transaction: "each" });
    }
    expect(await ds.query(`SELECT table_name FROM information_schema.tables WHERE table_name IN ('EmailLayout','EmailTemplate')`)).toHaveLength(0);
    const applied = await ds.runMigrations({ transaction: "each" });
    expect(applied[0]?.name).toBe("EmailTemplates1767000000000");
  }, 60_000);
});
