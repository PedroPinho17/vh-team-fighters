/**
 * Garage (local / CI object storage) gives a bucket created through the S3 API only a
 * *local* alias, tied to the access key. Signed requests find it, but the browser's CORS
 * preflight (OPTIONS, unsigned) does not: Garage answers it without the bucket's CORS rule
 * and the presigned PUT fails with «Failed to fetch». A global alias fixes that; only the
 * Garage admin API can add one. R2 / S3 have no such thing: this runs only when
 * GARAGE_ADMIN_URL and GARAGE_ADMIN_TOKEN are set.
 */

type GarageBucket = {
  id: string;
  globalAliases: string[];
  localAliases: Array<{ accessKeyId: string; alias: string }>;
};

export type GarageAliasResult = "aliased" | "already-global" | "not-found";

export type GarageAdminConfig = { url: string; token: string };

/** Admin API settings from the environment, or null when not configured. */
export function garageAdminConfig(env: NodeJS.ProcessEnv = process.env): GarageAdminConfig | null {
  const url = env.GARAGE_ADMIN_URL?.trim().replace(/\/+$/, "");
  const token = env.GARAGE_ADMIN_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token };
}

async function adminCall<T>(
  config: GarageAdminConfig,
  path: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
): Promise<T> {
  const res = await fetchImpl(`${config.url}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${config.token}`, "content-type": "application/json" },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`Garage admin ${path} HTTP ${res.status}`);
  return (await res.json()) as T;
}

/**
 * Gives `bucket` (local alias of `accessKeyId`) a global alias of the same name.
 * Safe to run on every start: a bucket that already has the global alias is left alone.
 */
export async function ensureGarageGlobalAlias(
  config: GarageAdminConfig,
  bucket: string,
  accessKeyId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<GarageAliasResult> {
  const buckets = await adminCall<GarageBucket[]>(config, "/v2/ListBuckets", { method: "GET" }, fetchImpl);
  if (buckets.some((b) => b.globalAliases.includes(bucket))) return "already-global";
  const target = buckets.find((b) =>
    b.localAliases.some((l) => l.alias === bucket && l.accessKeyId === accessKeyId),
  );
  if (!target) return "not-found";
  await adminCall(
    config,
    "/v2/AddBucketAlias",
    { method: "POST", body: JSON.stringify({ bucketId: target.id, globalAlias: bucket }) },
    fetchImpl,
  );
  return "aliased";
}
