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
const TEST_DB = "vh_notifications_test";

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

/**
 * Every migration on an empty database, then the Notifications tables: the unique key
 * (notification, member, channel), the cascades and a down → up round trip.
 */
describe("Notifications migration against Postgres", () => {
  let admin: DataSource;
  let ds: DataSource;
  let available = false;

  beforeAll(async () => {
    available = await canReachPostgres();
    if (!available) {
      if (process.env.CI || SOURCE_URL) {
        throw new Error(
          "Postgres inacessível: os testes das notificações não podem ser ignorados quando DATABASE_URL ou CI estão definidos.",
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
    await ds.query(
      `INSERT INTO "Member" ("id","fullName","isAthlete","isMember") VALUES ('m1','Ana Silva',true,false), ('m2','Rui Costa',true,false)`,
    );
  }, 120_000);

  afterAll(async () => {
    if (!available) return;
    await ds?.destroy();
    await admin.query(`DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE)`);
    await admin.destroy();
  }, 60_000);

  async function insertNotification(id: string) {
    await ds.query(
      `INSERT INTO "Notification" ("id","channel","audienceType","audienceParams","templateKey","subject","bodyTemplate","createdByUserId")
       VALUES ($1,'EMAIL_AND_WHATSAPP','UNPAID','{"period":"2026-12"}','payment_reminder','Lembrete','Olá {nome}','u1')`,
      [id],
    );
  }

  it("rejects a second row for the same notification, member and channel", async () => {
    if (!available) return;
    await insertNotification("n1");
    await ds.query(
      `INSERT INTO "NotificationRecipient" ("id","notificationId","memberId","channel","renderedBody","destination")
       VALUES ('r1','n1','m1','EMAIL','Olá Ana','ana@example.com'), ('r2','n1','m1','WHATSAPP','Olá Ana','+351912345678')`,
    );
    await expect(
      ds.query(
        `INSERT INTO "NotificationRecipient" ("id","notificationId","memberId","channel","renderedBody")
         VALUES ('r3','n1','m1','EMAIL','Outra vez')`,
      ),
    ).rejects.toThrow(/NotificationRecipient_notification_member_channel_key/);
    const [row] = await ds.query(`SELECT status FROM "NotificationRecipient" WHERE id = 'r1'`);
    expect(row.status).toBe("QUEUED");
  });

  it("rejects an unknown status and keeps the params as JSONB", async () => {
    if (!available) return;
    await expect(
      ds.query(`UPDATE "NotificationRecipient" SET status = 'DELIVERED' WHERE id = 'r1'`),
    ).rejects.toThrow();
    const [n] = await ds.query(`SELECT "audienceParams"->>'period' AS period FROM "Notification" WHERE id = 'n1'`);
    expect(n.period).toBe("2026-12");
  });

  it("cascades from the notification and the member; the author becomes null", async () => {
    if (!available) return;
    await insertNotification("n2");
    await ds.query(
      `INSERT INTO "NotificationRecipient" ("id","notificationId","memberId","channel","renderedBody")
       VALUES ('r4','n2','m2','EMAIL','Olá Rui')`,
    );
    await ds.query(`DELETE FROM "Member" WHERE id = 'm2'`);
    expect(await ds.query(`SELECT id FROM "NotificationRecipient" WHERE id = 'r4'`)).toHaveLength(0);

    await ds.query(`DELETE FROM "Notification" WHERE id = 'n1'`);
    expect(await ds.query(`SELECT id FROM "NotificationRecipient" WHERE "notificationId" = 'n1'`)).toHaveLength(0);

    await ds.query(`DELETE FROM "user" WHERE id = 'u1'`);
    const [n2] = await ds.query(`SELECT "createdByUserId" FROM "Notification" WHERE id = 'n2'`);
    expect(n2.createdByUserId).toBeNull();
  });

  it("down removes the tables and the settings column; up brings them back", async () => {
    if (!available) return;
    // Later migrations are undone first, until the Notifications one is reverted.
    // Bounded by the registered migrations so new ones never cut the loop short.
    for (let i = 0; i < ds.migrations.length; i += 1) {
      const reverted = await ds.query(
        `SELECT table_name FROM information_schema.tables WHERE table_name = 'Notification'`,
      );
      if (!reverted.length) break;
      await ds.undoLastMigration({ transaction: "each" });
    }
    const tables = await ds.query(
      `SELECT table_name FROM information_schema.tables WHERE table_name IN ('Notification','NotificationRecipient')`,
    );
    expect(tables).toHaveLength(0);
    const cols = await ds.query(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'BillingSettings' AND column_name = 'whatsappGroupName'`,
    );
    expect(cols).toHaveLength(0);

    const applied = await ds.runMigrations({ transaction: "each" });
    expect(applied[0]?.name).toMatch(/^Notifications/);
    const back = await ds.query(
      `SELECT table_name FROM information_schema.tables WHERE table_name IN ('Notification','NotificationRecipient')`,
    );
    expect(back).toHaveLength(2);
  }, 60_000);
});
