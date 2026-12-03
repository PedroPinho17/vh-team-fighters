process.env.TZ = "UTC";

import "reflect-metadata";
import { AppDataSource } from "./data-source";

/**
 * Promote an existing user to SUPER_ADMIN.
 * Only changes `role` (and `updatedAt`): never passwords, sessions or content —
 * safe to run in production, unlike the seed.
 *
 *   pnpm db:promote-super-admin admin@example.pt          (dev, from the repo)
 *   node dist/promote-super-admin.js admin@example.pt     (inside the API image, in packages/database)
 */
async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !email.includes("@")) {
    throw new Error("Uso: promote-super-admin <email>");
  }

  const ds = await AppDataSource.initialize();
  try {
    const before = (await ds.query(
      `SELECT id, role FROM "user" WHERE lower(email) = $1`,
      [email],
    )) as Array<{ id: string; role: string }>;
    if (before.length === 0) {
      throw new Error(`Utilizador não encontrado: ${email}`);
    }
    if (before[0].role === "SUPER_ADMIN") {
      console.log(`${email} já é SUPER_ADMIN.`);
      return;
    }
    await ds.query(
      `UPDATE "user" SET role = 'SUPER_ADMIN', "updatedAt" = CURRENT_TIMESTAMP WHERE id = $1`,
      [before[0].id],
    );
    console.log(`${email}: ${before[0].role} → SUPER_ADMIN`);
  } finally {
    await ds.destroy();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
