/**
 * One-off: move athlete photos, CVs and assistant documents to the private bucket.
 *
 *   node dist/media/move-private-objects.cli.js --dry-run   # list only
 *   node dist/media/move-private-objects.cli.js             # move
 *
 * Uses the API's S3 settings (S3_ENDPOINT, S3_ACCESS_KEY, S3_SECRET_KEY, S3_BUCKET,
 * S3_PRIVATE_BUCKET). Safe to run more than once. See docs/engenharia/11-operacao.md §9.
 */
import { createS3Client, DEFAULT_PRIVATE_BUCKET } from "./media.service";
import { movePrivateObjects } from "./move-private-objects";

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const publicBucket = process.env.S3_BUCKET ?? "vh-media";
  const privateBucket = process.env.S3_PRIVATE_BUCKET?.trim() || DEFAULT_PRIVATE_BUCKET;
  console.log(
    `${dryRun ? "[simulação] " : ""}De «${publicBucket}» para «${privateBucket}»: members/, cvs/, assistant-docs/`,
  );
  const summary = await movePrivateObjects({
    client: createS3Client(),
    publicBucket,
    privateBucket,
    dryRun,
    log: (line) => console.log(line),
  });
  console.log(
    `Encontrados ${summary.found}; copiados ${summary.copied}; já no privado ${summary.alreadyPrivate}; ` +
      `apagados do público ${summary.deletedFromPublic}; falhas ${summary.failed.length}.`,
  );
  if (summary.failed.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
