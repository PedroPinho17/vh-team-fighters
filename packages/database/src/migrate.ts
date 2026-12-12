process.env.TZ = "UTC";

import "reflect-metadata";
import { AppDataSource } from "./data-source";
import { superuserConnectionWarning } from "./connection-role";

async function main() {
  const ds = await AppDataSource.initialize();
  // Production should use the app role (no superuser); dev keeps the image superuser.
  if (process.env.NODE_ENV === "production") {
    const warning = await superuserConnectionWarning(ds);
    if (warning) console.warn(warning);
  }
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
