#!/usr/bin/env node
/**
 * pnpm dev:snapshot — encrypted local Postgres + Garage volume copy.
 * Usage: node scripts/dev-snapshot.mjs [--with-env]
 * Passphrase: prompt (twice) or DEV_SNAPSHOT_PASSPHRASE.
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ROOT,
  SNAPSHOT_DIR,
  FILE_EXT,
  SnapshotError,
  assertComposeStackUp,
  assertLocalDevDatabase,
  assertNotProduction,
  atomicWrite,
  buildManifest,
  composeProjectName,
  defaultRun,
  dumpPostgres,
  encryptBuffer,
  fileSize,
  formatBytes,
  gitHead,
  latestMigrationName,
  makeWorkDir,
  packPayload,
  parseArgs,
  readEnvBytes,
  readPassphrase,
  removeWorkDir,
  resolveDatabaseUrl,
  snapshotGarageVolumes,
  stampNow,
} from "./dev-snapshot-lib.mjs";

/**
 * @param {string[]} [argv]
 * @param {object} [deps]
 * @returns {Promise<string|number>} path of snapshot, or 0 on --help
 */
export async function main(argv = process.argv.slice(2), deps = {}) {
  const run = deps.run ?? defaultRun;
  const env = deps.env ?? process.env;
  const args = parseArgs(["snapshot", ...argv.filter((a) => a !== "snapshot")]);

  if (args.help) {
    console.log(`Utilização: pnpm dev:snapshot [--with-env]

Cria um ficheiro cifrado .dev-snapshots/vh-dev-<data>.vhsnap com:
  - dump Postgres (pg_dump -Fc dentro do contentor)
  - volumes Garage data + meta
  - opcionalmente o .env (--with-env)

Frase-passe: pedida duas vezes (sem eco) ou variável DEV_SNAPSHOT_PASSPHRASE.`);
    return 0;
  }

  assertNotProduction(env);
  const dbUrl = resolveDatabaseUrl(env);
  assertLocalDevDatabase(dbUrl);
  assertComposeStackUp(run);

  const passphrase = await readPassphrase({
    confirm: true,
    env,
    promptFn: deps.promptFn,
  });

  const work = deps.workDir ?? makeWorkDir("vh-snap-");
  try {
    const dumpPath = join(work, "postgres.dump");
    console.log("A exportar Postgres…");
    dumpPostgres(run, dumpPath);

    console.log("A parar o Garage brevemente e a arquivar volumes…");
    const project = composeProjectName(run);
    const garage = snapshotGarageVolumes(run, { project, outDir: work });

    /** @type {Record<string, Buffer>} */
    const parts = {
      "postgres.dump": readFileSync(dumpPath),
      "garage_data.tar.gz": garage.data,
      "garage_meta.tar.gz": garage.meta,
    };

    let envIncluded = false;
    if (args.withEnv) {
      const envBytes = readEnvBytes(join(ROOT, ".env"));
      if (!envBytes) {
        throw new SnapshotError("Pedido --with-env mas .env não existe na raiz do repositório.");
      }
      parts.dotenv = envBytes;
      envIncluded = true;
    }

    const manifest = buildManifest({
      createdAt: new Date().toISOString(),
      gitCommit: gitHead(run),
      latestMigration: latestMigrationName(run),
      parts: {
        postgres: true,
        garageData: true,
        garageMeta: true,
        env: envIncluded,
      },
      sizes: {
        postgres: parts["postgres.dump"].length,
        garageData: parts["garage_data.tar.gz"].length,
        garageMeta: parts["garage_meta.tar.gz"].length,
        env: envIncluded ? parts.dotenv.length : 0,
      },
    });

    const payload = packPayload(manifest, parts);
    const encrypted = encryptBuffer(payload, passphrase);
    const outName = `vh-dev-${stampNow()}${FILE_EXT}`;
    const outPath = join(deps.snapshotDir ?? SNAPSHOT_DIR, outName);
    atomicWrite(outPath, encrypted);

    console.log("");
    console.log(`Snapshot criado: ${outPath}`);
    console.log(`Tamanho: ${formatBytes(fileSize(outPath))} (${fileSize(outPath)} bytes)`);
    console.log(
      "Atenção: este ficheiro contém dados pessoais (nomes, emails, telefones de atletas).",
    );
    console.log(
      "Move-o só por um canal privado e apaga-o depois de o restaurares no outro PC.",
    );
    return outPath;
  } finally {
    if (!deps.keepWorkDir) removeWorkDir(work);
  }
}

const thisFile = resolve(fileURLToPath(import.meta.url));
const invoked = process.argv[1] ? resolve(process.argv[1]) : "";
if (invoked === thisFile) {
  main().then(
    () => process.exit(0),
    (err) => {
      const msg = err instanceof SnapshotError ? err.message : err?.stack || String(err);
      console.error(msg);
      process.exit(err instanceof SnapshotError ? err.exitCode : 1);
    },
  );
}
