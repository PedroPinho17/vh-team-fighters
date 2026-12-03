process.env.TZ = "UTC";

import "reflect-metadata";
import { AppDataSource } from "./data-source";

async function main() {
  const ds = await AppDataSource.initialize();
  try {
    const executed = await ds.runMigrations({ transaction: "each" });
    if (executed.length === 0) {
      console.log("No pending migrations.");
    } else {
      for (const migration of executed) {
        console.log(`Applied migration: ${migration.name}`);
      }
    }
  } finally {
    await ds.destroy();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
