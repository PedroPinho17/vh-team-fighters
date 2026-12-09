#!/usr/bin/env node
/**
 * pnpm dev:restore <file> — decrypt and restore local Postgres + Garage.
 * Usage: node scripts/dev-restore.mjs <file.vhsnap> [--yes] [--overwrite-env]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ROOT,
  SnapshotError,
  assertComposeStackUp,
  assertLocalDevDatabase,
  assertNotProduction,
  composeProjectName,
  confirmDestructive,
  decryptBuffer,
  defaultRun,
  formatBytes,
  gitHead,
  latestMigrationName,
  makeWorkDir,
  parseArgs,
  readPassphrase,
  removeWorkDir,
  resolveDatabaseUrl,
  restoreEnvFile,
  restoreGarageVolumes,
  restorePostgres,
  unpackPayload,
} from "./dev-snapshot-lib.mjs";

/**
 * @param {string[]} [argv]
 * @param {object} [deps]
 */
export async function main(argv = process.argv.slice(2), deps = {}) {
  const run = deps.run ?? defaultRun;
  const env = deps.env ?? process.env;
  const args = parseArgs(["restore", ...argv.filter((a) => a !== "restore")]);

  if (args.help) {
    console.log(`Utilização: pnpm dev:restore <ficheiro.vhsnap> [--yes] [--overwrite-env]

Restaura a base Postgres e os volumes Garage a partir de um snapshot cifrado.
Exige a stack local (pnpm docker:up). Corre pnpm db:migrate no fim.`);
    return 0;
  }

  if (!args.file) {
    throw new SnapshotError("Indica o ficheiro .vhsnap: pnpm dev:restore <ficheiro>");
  }

  assertNotProduction(env);
  const dbUrl = resolveDatabaseUrl(env);
  assertLocalDevDatabase(dbUrl);
  assertComposeStackUp(run);

  await confirmDestructive(
    "Isto substitui a base de dados e as imagens locais. Escreve sim para continuar: ",
    { yes: args.yes, confirmFn: deps.confirmFn },
  );

  const passphrase = await readPassphrase({
    confirm: false,
    env,
    promptFn: deps.promptFn,
  });

  const filePath = resolve(args.file);
  const fileBuf = readFileSync(filePath);
  const plaintext = decryptBuffer(fileBuf, passphrase);
  const { manifest, parts } = unpackPayload(plaintext);

  console.log("");
  console.log("Conteúdo do snapshot:");
  console.log(`  Criado em:     ${manifest.createdAt}`);
  console.log(`  Commit git:    ${manifest.gitCommit ?? "(desconhecido)"}`);
  console.log(`  Migração:      ${manifest.latestMigration ?? "(desconhecida)"}`);
  console.log(
    `  Partes:        postgres=${manifest.parts.postgres} garageData=${manifest.parts.garageData} garageMeta=${manifest.parts.garageMeta} env=${manifest.parts.env}`,
  );
  console.log(
    `  Tamanhos:      pg=${formatBytes(manifest.sizes.postgres)} data=${formatBytes(manifest.sizes.garageData)} meta=${formatBytes(manifest.sizes.garageMeta)}`,
  );

  if (!parts["postgres.dump"] || !parts["garage_data.tar.gz"] || !parts["garage_meta.tar.gz"]) {
    throw new SnapshotError("Snapshot incompleto (faltam postgres e/ou volumes Garage).");
  }

  const work = deps.workDir ?? makeWorkDir("vh-restore-");
  let envResult = "absent";
  try {
    const dumpPath = join(work, "postgres.dump");
    writeFileSync(dumpPath, parts["postgres.dump"]);

    console.log("A restaurar Postgres…");
    restorePostgres(run, dumpPath);

    console.log("A restaurar volumes Garage…");
    const project = composeProjectName(run);
    restoreGarageVolumes(run, {
      project,
      workDir: work,
      dataTar: parts["garage_data.tar.gz"],
      metaTar: parts["garage_meta.tar.gz"],
    });

    if (manifest.parts.env && parts.dotenv) {
      envResult = restoreEnvFile({
        destPath: join(ROOT, ".env"),
        bytes: parts.dotenv,
        overwriteEnv: args.overwriteEnv,
        existsSyncFn: deps.existsSyncFn,
        copyFileSyncFn: deps.copyFileSyncFn,
        writeFileSyncFn: deps.writeFileSyncFn,
      });
      if (envResult === "skipped") {
        console.log(
          ".env já existe — não foi substituído (usa --overwrite-env para forçar; fica .env.bak).",
        );
      } else if (envResult === "backed-up-and-overwritten") {
        console.log(".env substituído (cópia de segurança em .env.bak).");
      } else {
        console.log(".env escrito a partir do snapshot.");
      }
    }

    console.log("A aplicar migrações (pnpm db:migrate)…");
    const migrate = run("pnpm", ["db:migrate"], {
      capture: deps.captureMigrate ?? false,
      env: { ...env, NODE_OPTIONS: env.NODE_OPTIONS },
    });
    if (migrate.status !== 0) {
      throw new SnapshotError(
        `pnpm db:migrate falhou: ${migrate.stderr || migrate.stdout || "(ver saída acima)"}`,
      );
    }

    const currentCommit = gitHead(run);
    const currentMigration = latestMigrationName(run);

    console.log("");
    console.log("Restauro concluído.");
    console.log(`  Snapshot:  commit ${manifest.gitCommit ?? "?"} · migração ${manifest.latestMigration ?? "?"}`);
    console.log(`  Atual:     commit ${currentCommit ?? "?"} · migração ${currentMigration ?? "?"}`);
    console.log(
      `  Restaurado: Postgres, Garage (data+meta)${manifest.parts.env ? `, .env (${envResult})` : ""}`,
    );
    console.log("  Seguinte:  pnpm dev");
    return { manifest, envResult, currentCommit, currentMigration };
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
