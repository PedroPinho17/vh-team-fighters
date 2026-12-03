import "reflect-metadata";
import { config as loadEnv } from "dotenv";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { DataSource } from "typeorm";
import { createTypeOrmOptions } from "./typeorm.config";

for (const path of [
  resolve(process.cwd(), "../../.env"),
  resolve(process.cwd(), ".env"),
]) {
  if (existsSync(path)) loadEnv({ path });
}

export const AppDataSource = new DataSource(createTypeOrmOptions());

export default AppDataSource;
