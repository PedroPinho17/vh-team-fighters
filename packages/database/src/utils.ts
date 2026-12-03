/** Strip Prisma-style `schema=` query params that confuse node-postgres / TypeORM. */
export function normalizeDatabaseUrl(url: string | undefined): string {
  if (!url) {
    throw new Error("DATABASE_URL is required");
  }
  try {
    const parsed = new URL(url);
    parsed.searchParams.delete("schema");
    return parsed.toString();
  } catch {
    return url.replace(/([?&])schema=[^&]*/g, "").replace(/[?&]$/, "");
  }
}
