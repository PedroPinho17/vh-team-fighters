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
const TEST_DB = "vh_slug_redirects_test";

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


/** SlugRedirect on a fresh database: one target per row, unique old slugs per kind, cascades, down → up. */
describe("SlugRedirects migration against Postgres", () => {
  let admin: DataSource;
  let ds: DataSource;
  let available = false;

  beforeAll(async () => {
    available = await canReachPostgres();
    if (!available) {
      if (process.env.CI || SOURCE_URL) {
        throw new Error(
          "Postgres inacessível: os testes dos redirecionamentos não podem ser ignorados quando DATABASE_URL ou CI estão definidos.",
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
      `INSERT INTO "Modality" ("id","slug","name","order","published","updatedAt") VALUES ('mod1','muay-thai','Muay Thai',1,true,now()), ('mod2','boxe','Boxe',2,true,now())`,
    );
    await ds.query(
      `INSERT INTO "Post" ("id","title","slug","body","published","updatedAt") VALUES ('p1','Treino','treino-sabado','x',true,now())`,
    );
  }, 120_000);

  afterAll(async () => {
    if (!available) return;
    await ds?.destroy();
    await admin.query(`DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE)`);
    await admin.destroy();
  }, 60_000);

  it("needs exactly one target", async () => {
    if (!available) return;
    await expect(
      ds.query(`INSERT INTO "SlugRedirect" ("id","oldSlug") VALUES ('x1','orfao')`),
    ).rejects.toThrow(/SlugRedirect_one_target_check/);
    await expect(
      ds.query(`INSERT INTO "SlugRedirect" ("id","oldSlug","modalityId","postId") VALUES ('x2','dois','mod1','p1')`),
    ).rejects.toThrow(/SlugRedirect_one_target_check/);
  });

  it("keeps old slugs unique per kind, not across kinds", async () => {
    if (!available) return;
    await ds.query(`INSERT INTO "SlugRedirect" ("id","oldSlug","modalityId") VALUES ('r1','muay-tay','mod1')`);
    await expect(
      ds.query(`INSERT INTO "SlugRedirect" ("id","oldSlug","modalityId") VALUES ('r2','muay-tay','mod2')`),
    ).rejects.toThrow(/SlugRedirect_modality_oldSlug_key/);
    await ds.query(`INSERT INTO "SlugRedirect" ("id","oldSlug","postId") VALUES ('r3','muay-tay','p1')`);
  });

  it("goes away with its modality or post", async () => {
    if (!available) return;
    await ds.query(`DELETE FROM "Modality" WHERE id = 'mod1'`);
    await ds.query(`DELETE FROM "Post" WHERE id = 'p1'`);
    expect(await ds.query(`SELECT id FROM "SlugRedirect"`)).toHaveLength(0);
  });

  it("down drops the table; up recreates it", async () => {
    if (!available) return;
    // Later migrations are undone first, until the SlugRedirects one is reverted.
    // Bounded by the registered migrations so new ones never cut the loop short.
    for (let i = 0; i < ds.migrations.length; i += 1) {
      const present = await ds.query(`SELECT table_name FROM information_schema.tables WHERE table_name = 'SlugRedirect'`);
      if (!present.length) break;
      await ds.undoLastMigration({ transaction: "each" });
    }
    const gone = await ds.query(`SELECT table_name FROM information_schema.tables WHERE table_name = 'SlugRedirect'`);
    expect(gone).toHaveLength(0);
    const applied = await ds.runMigrations({ transaction: "each" });
    expect(applied[0]?.name).toBe("SlugRedirects1766800000000");
  }, 60_000);
});
