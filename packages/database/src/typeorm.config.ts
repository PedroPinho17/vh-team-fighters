import type { DataSourceOptions } from "typeorm";
import { entities } from "./entities";
import { InitialSchema1764750000000 } from "./migrations/1764750000000-InitialSchema";
import { normalizeDatabaseUrl } from "./utils";

export function createTypeOrmOptions(
  overrides: Partial<DataSourceOptions> = {},
): DataSourceOptions {
  const isProd = process.env.NODE_ENV === "production";
  const rawUrl = process.env.DATABASE_URL;
  const base: DataSourceOptions = {
    type: "postgres",
    url: rawUrl
      ? normalizeDatabaseUrl(rawUrl)
      : "postgresql://vh:vhsecret@127.0.0.1:5435/vh_team",
    entities: [...entities],
    migrations: [InitialSchema1764750000000],
    synchronize: false,
    logging: isProd ? ["error"] : ["error", "warn"],
  };
  return { ...base, ...overrides } as DataSourceOptions;
}
