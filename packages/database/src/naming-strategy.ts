import { DefaultNamingStrategy, type Table } from "typeorm";

function tableName(tableOrName: Table | string): string {
  return typeof tableOrName === "string" ? tableOrName : tableOrName.name;
}

/**
 * Generates constraint names the way Prisma did (`<table>_pkey`,
 * `<table>_<column>_fkey`), so entity metadata matches the initial migration
 * and `migration:generate` does not try to rename existing constraints.
 * Index names are set explicitly on each entity.
 */
export class PrismaCompatibleNamingStrategy extends DefaultNamingStrategy {
  override primaryKeyName(tableOrName: Table | string): string {
    return `${tableName(tableOrName)}_pkey`;
  }

  override foreignKeyName(tableOrName: Table | string, columnNames: string[]): string {
    return `${tableName(tableOrName)}_${columnNames.join("_")}_fkey`;
  }
}
