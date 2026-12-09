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
const TEST_DB = "vh_push_subscription_test";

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

const enumValues = async (ds: DataSource) =>
  (
    await ds.query(
      `SELECT string_agg(e.enumlabel, ',' ORDER BY e.enumsortorder) AS v
       FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
       WHERE t.typname = 'NotificationRecipientChannel'`,
    )
  )[0].v as string;

/**
 * Every migration on an empty database, then push_subscription: unique endpoint, cascade
 * with the user, the PUSH recipient channel, and a down → up round trip with PUSH rows.
 */
describe("PushSubscription migration against Postgres", () => {
  let admin: DataSource;
  let ds: DataSource;
  let available = false;

  beforeAll(async () => {
    available = await canReachPostgres();
    if (!available) {
      if (process.env.CI || SOURCE_URL) {
        throw new Error(
          "Postgres inacessível: os testes das subscrições push não podem ser ignorados quando DATABASE_URL ou CI estão definidos.",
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
      `INSERT INTO "user" ("id","name","email","emailVerified","createdAt","updatedAt")
       VALUES ('u1','Admin','admin@example.com',true,now(),now()), ('u2','Treinador','coach@example.com',true,now(),now())`,
    );
    await ds.query(`INSERT INTO "Member" ("id","fullName","isAthlete","isMember") VALUES ('m1','Ana Silva',true,false)`);
  }, 120_000);

  afterAll(async () => {
    if (!available) return;
    await ds?.destroy();
    await admin.query(`DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE)`);
    await admin.destroy();
  }, 60_000);

  const insertSub = (id: string, userId: string, endpoint: string) =>
    ds.query(
      `INSERT INTO "push_subscription" ("id","userId","endpoint","p256dh","auth") VALUES ($1,$2,$3,'k','a')`,
      [id, userId, endpoint],
    );

  it("one row per endpoint, removed with its user", async () => {
    if (!available) return;
    await insertSub("s1", "u1", "https://fcm.googleapis.com/fcm/send/1");
    await expect(insertSub("s2", "u2", "https://fcm.googleapis.com/fcm/send/1")).rejects.toThrow(/push_subscription_endpoint_key/);
    await insertSub("s3", "u2", "https://fcm.googleapis.com/fcm/send/2");
    await ds.query(`DELETE FROM "user" WHERE id = 'u2'`);
    const left = await ds.query(`SELECT id FROM "push_subscription" ORDER BY id`);
    expect(left.map((r: { id: string }) => r.id)).toEqual(["s1"]);
  });

  it("PUSH is a recipient channel, and down → up keeps email / WhatsApp rows", async () => {
    if (!available) return;
    expect(await enumValues(ds)).toBe("EMAIL,WHATSAPP,PUSH");
    await ds.query(
      `INSERT INTO "Notification" ("id","channel","audienceType","audienceParams","templateKey","subject","bodyTemplate","createdByUserId")
       VALUES ('n1','EMAIL','MEMBERS','{}'::jsonb,'general','Aviso','Olá','u1')`,
    );
    await ds.query(
      `INSERT INTO "NotificationRecipient" ("id","notificationId","memberId","channel","status","destination","renderedBody")
       VALUES ('r-email','n1','m1','EMAIL','SENT','ana@example.com','Olá'),
              ('r-push','n1','m1','PUSH','QUEUED','ana@example.com','Olá')`,
    );

    // Migrations after PushSubscription may be on top; undo until that one is reverted.
    for (;;) {
      const latest = await ds.query(
        `SELECT name FROM "migrations" ORDER BY id DESC LIMIT 1`,
      );
      const name = String(latest[0]?.name ?? "");
      await ds.undoLastMigration({ transaction: "each" });
      if (name.startsWith("PushSubscription")) break;
      if (!name) throw new Error("migrations table empty before reaching PushSubscription");
    }
    expect(await enumValues(ds)).toBe("EMAIL,WHATSAPP");
    expect((await ds.query(`SELECT to_regclass('public.push_subscription') AS t`))[0].t).toBeNull();
    const rows = await ds.query(`SELECT id, channel::text AS channel FROM "NotificationRecipient" ORDER BY id`);
    expect(rows).toEqual([{ id: "r-email", channel: "EMAIL" }]);

    await ds.runMigrations({ transaction: "each" });
    expect(await enumValues(ds)).toBe("EMAIL,WHATSAPP,PUSH");
    expect((await ds.query(`SELECT to_regclass('public.push_subscription') AS t`))[0].t).toBe("push_subscription");
  }, 60_000);
});
