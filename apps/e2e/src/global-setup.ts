import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { resolve } from "node:path";
import { connect } from "node:net";
import { symmetricEncrypt } from "better-auth/crypto";
import pg from "pg";
import {
  ADMIN,
  API_PORT,
  BETTER_AUTH_SECRET,
  DATABASE_URL,
  E2E_DATABASE,
  POSTGRES_ADMIN_URL,
  REDIS_URL,
  ROOT,
  WEB_PORT,
  appEnv,
} from "./env";
import { E2E_TOTP_SECRET } from "./totp";
import { SCHEDULE_FIXTURE } from "./fixtures";

function portInUse(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ host: "127.0.0.1", port });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });
}

async function waitFor<T>(label: string, attempt: () => Promise<T>, tries = 30): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      return await attempt();
    } catch (error) {
      lastError = error;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  throw new Error(`${label} não respondeu: ${lastError instanceof Error ? lastError.message : String(lastError)}`);
}

/** FLUSHDB on the E2E Redis database only (rate limits, caches and queues of the last run). */
async function flushRedis(url: string): Promise<void> {
  const parsed = new URL(url);
  const db = Number(parsed.pathname.replace("/", "") || "0");
  if (!db) throw new Error("O Redis dos E2E tem de usar uma base própria (ex.: redis://127.0.0.1:6382/5).");
  await new Promise<void>((resolve, reject) => {
    const socket = connect({ host: parsed.hostname, port: Number(parsed.port || 6379) });
    let reply = "";
    socket.once("error", reject);
    socket.on("data", (chunk) => {
      reply += chunk.toString();
      if (reply.split("\r\n").filter(Boolean).length >= 2) {
        socket.end();
        if (reply.includes("-ERR") || reply.includes("-NOAUTH")) reject(new Error(reply.trim()));
        else resolve();
      }
    });
    socket.write(`SELECT ${db}\r\nFLUSHDB\r\n`);
  });
}

function run(command: string) {
  execSync(command, { cwd: ROOT, stdio: "inherit", env: { ...process.env, ...appEnv() } });
}

/**
 * Prepares a clean E2E database: migrations, seed, and the test admin (SUPER_ADMIN, no
 * forced password change, TOTP already set up with the known secret of src/totp.ts).
 */
export default async function globalSetup() {
  for (const port of [WEB_PORT, API_PORT]) {
    if (await portInUse(port)) {
      throw new Error(
        `A porta ${port} está ocupada. Os E2E arrancam a web (${WEB_PORT}) e a API (${API_PORT}) em modo produção ` +
          "e partilham a pasta apps/web/.next com o pnpm dev: pára o pnpm dev antes de correr pnpm e2e.",
      );
    }
  }

  // A clean database on every run: no leftovers between runs.
  await waitFor("Postgres", async () => {
    const admin = new pg.Client({ connectionString: POSTGRES_ADMIN_URL });
    await admin.connect();
    try {
      await admin.query(`DROP DATABASE IF EXISTS "${E2E_DATABASE}" WITH (FORCE)`);
      await admin.query(`CREATE DATABASE "${E2E_DATABASE}"`);
    } finally {
      await admin.end();
    }
  });
  await waitFor("Redis", () => flushRedis(REDIS_URL));

  // The web Data Cache survives between runs: never serve a response from an old database.
  rmSync(resolve(ROOT, "apps/web/.next/cache/fetch-cache"), { recursive: true, force: true });

  if (process.env.E2E_SKIP_BUILD !== "1") {
    run("pnpm --filter @vh/shared build");
    run("pnpm --filter @vh/database build");
  }
  run("pnpm --filter @vh/database migrate:dev");
  run("pnpm --filter @vh/database seed");

  const db = new pg.Client({ connectionString: DATABASE_URL });
  await db.connect();
  try {
    const { rows } = await db.query<{ id: string }>(`SELECT id FROM "user" WHERE email = $1`, [ADMIN.email]);
    const userId = rows[0]?.id;
    if (!userId) throw new Error("O seed não criou o admin de teste.");
    // Imported secrets are stored as `base32:<secret>` (Better Auth twoFactor plugin).
    const secret = await symmetricEncrypt({ key: BETTER_AUTH_SECRET, data: `base32:${E2E_TOTP_SECRET}` });
    const backupCodes = await symmetricEncrypt({ key: BETTER_AUTH_SECRET, data: JSON.stringify([]) });
    await db.query(`DELETE FROM "twoFactor" WHERE "userId" = $1`, [userId]);
    await db.query(
      `INSERT INTO "twoFactor" (id, secret, "backupCodes", "userId", verified) VALUES ($1, $2, $3, $4, true)`,
      [`e2e-${userId}`, secret, backupCodes, userId],
    );
    await db.query(
      `UPDATE "user" SET "mustChangePassword" = false, "twoFactorEnabled" = true WHERE id = $1`,
      [userId],
    );

    // Two classes linked to two catalogue modalities, so /horarios shows the modality filter
    // (the seed classes are not linked to the catalogue). Written before the web starts.
    for (const slot of SCHEDULE_FIXTURE) {
      const { rows: modality } = await db.query<{ id: string }>(
        `SELECT id FROM "Modality" WHERE slug = $1`,
        [slot.modalitySlug],
      );
      if (!modality[0]) throw new Error(`O seed não tem a modalidade ${slot.modalitySlug}.`);
      const slotId = randomUUID();
      await db.query(
        `INSERT INTO "TrainingSlot" (id, day, "startTime", "endTime", modality, "modalityId", level, note, "sortOrder", published)
         VALUES ($1, $2, $3, $4, $5, $6, NULL, $7, 10, true)`,
        [slotId, slot.day, slot.startTime, slot.endTime, slot.modalityName, modality[0].id, slot.note],
      );
      await db.query(
        `INSERT INTO "TrainingSlotModality" (id, "slotId", "modalityId") VALUES ($1, $2, $3)`,
        [randomUUID(), slotId, modality[0].id],
      );
    }
  } finally {
    await db.end();
  }
}
