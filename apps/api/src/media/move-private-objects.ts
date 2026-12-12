import {
  CopyObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  type S3Client,
} from "@aws-sdk/client-s3";
import { PRIVATE_FOLDERS } from "./media-folders";

/**
 * Moves athlete photos (`members/`), CVs (`cvs/`) and assistant documents (`assistant-docs/`)
 * from the public media bucket to the private one. Keys do not change (the API picks the
 * bucket from the key's folder), so nothing in the database needs updating.
 *
 * Idempotent: an object already in the private bucket with the same size is not copied
 * again; the public copy is deleted only after the private one is confirmed. Running it a
 * second time finds nothing left to move.
 */
export type MoveOptions = {
  client: Pick<S3Client, "send">;
  publicBucket: string;
  privateBucket: string;
  /** List what would move, change nothing. */
  dryRun?: boolean;
  log?: (line: string) => void;
};

export type MoveSummary = {
  found: number;
  copied: number;
  alreadyPrivate: number;
  deletedFromPublic: number;
  failed: string[];
};

async function sizeIn(
  client: MoveOptions["client"],
  bucket: string,
  key: string,
): Promise<number | null> {
  try {
    const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return head.ContentLength ?? 0;
  } catch {
    return null;
  }
}

export async function listPrivateKeysInPublicBucket(
  client: MoveOptions["client"],
  publicBucket: string,
): Promise<Array<{ key: string; size: number }>> {
  const out: Array<{ key: string; size: number }> = [];
  for (const folder of PRIVATE_FOLDERS) {
    let token: string | undefined;
    do {
      const page = await client.send(
        new ListObjectsV2Command({
          Bucket: publicBucket,
          Prefix: `${folder}/`,
          ContinuationToken: token,
        }),
      );
      for (const item of page.Contents ?? []) {
        if (item.Key) out.push({ key: item.Key, size: item.Size ?? 0 });
      }
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
  }
  return out;
}

export async function movePrivateObjects(opts: MoveOptions): Promise<MoveSummary> {
  const { client, publicBucket, privateBucket, dryRun = false } = opts;
  const log = opts.log ?? (() => undefined);
  if (!privateBucket || privateBucket === publicBucket) {
    throw new Error("O bucket privado tem de existir e ser diferente do bucket público.");
  }
  const summary: MoveSummary = {
    found: 0,
    copied: 0,
    alreadyPrivate: 0,
    deletedFromPublic: 0,
    failed: [],
  };
  const objects = await listPrivateKeysInPublicBucket(client, publicBucket);
  summary.found = objects.length;
  log(`${objects.length} objeto(s) de pastas privadas no bucket público.`);

  for (const { key, size } of objects) {
    try {
      const existing = await sizeIn(client, privateBucket, key);
      if (dryRun) {
        log(`${existing === size ? "já no privado" : "a copiar"}: ${key}`);
        continue;
      }
      if (existing === size) {
        summary.alreadyPrivate += 1;
      } else {
        await client.send(
          new CopyObjectCommand({
            Bucket: privateBucket,
            Key: key,
            CopySource: `${publicBucket}/${encodeURIComponent(key).replace(/%2F/g, "/")}`,
            MetadataDirective: "COPY",
          }),
        );
        if ((await sizeIn(client, privateBucket, key)) !== size) {
          throw new Error("cópia não confirmada no bucket privado");
        }
        summary.copied += 1;
      }
      await client.send(new DeleteObjectCommand({ Bucket: publicBucket, Key: key }));
      summary.deletedFromPublic += 1;
      log(`movido: ${key}`);
    } catch (error) {
      summary.failed.push(key);
      log(`FALHOU: ${key} (${error instanceof Error ? error.message : String(error)})`);
    }
  }
  return summary;
}
