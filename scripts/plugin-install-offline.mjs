/**
 * pnpm plugin:install-offline — install the project with no internet, from ./plugin.
 *
 *  1. pnpm install --offline --frozen-lockfile --store-dir ./plugin/pnpm-store
 *  2. docker load for every tarball in plugin/docker-images
 *
 * If node_modules was installed from another store (the normal global one), pnpm has to
 * remove it first: the script stops and explains, unless --purge is given. Stop `pnpm dev`
 * before running it.
 *
 * Usage: pnpm plugin:install-offline [--purge] [--skip-pnpm] [--skip-images]
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { IMAGES_DIR, ROOT, STORE_DIR, dockerAvailable, isMain, run } from "./plugin-lib.mjs";

/** storeDir recorded in node_modules/.modules.yaml (null when there is no install yet). */
export function installedStoreDir(modulesYaml) {
  const m = /^storeDir:\s*['"]?(.+?)['"]?\s*$/m.exec(modulesYaml ?? "");
  return m ? m[1] : null;
}

/** Same store folder? pnpm records the versioned folder (…/pnpm-store/v3). */
export function sameStore(recorded, storeDir) {
  if (!recorded) return true;
  const norm = (p) => resolve(p).replace(/[\\/]v\d+$/, "").toLowerCase();
  return norm(recorded) === norm(storeDir);
}

function installPackages(purge) {
  if (!existsSync(join(STORE_DIR, "v3"))) {
    throw new Error("plugin/pnpm-store está vazio. Com internet, corra pnpm plugin:sync primeiro.");
  }
  const modulesYaml = join(ROOT, "node_modules", ".modules.yaml");
  const recorded = existsSync(modulesYaml) ? installedStoreDir(readFileSync(modulesYaml, "utf8")) : null;
  const args = ["install", "--offline", "--frozen-lockfile", "--store-dir", STORE_DIR];
  if (!sameStore(recorded, STORE_DIR)) {
    if (!purge) {
      throw new Error(
        `node_modules foi instalado a partir de outra store (${recorded}).\n` +
          "Pare o pnpm dev e repita com --purge para o reinstalar a partir de plugin/pnpm-store:\n" +
          "  pnpm plugin:install-offline --purge",
      );
    }
    args.push("--config.confirmModulesPurge=false");
  }
  console.log(`[pnpm] pnpm ${args.join(" ")}`);
  if (run("pnpm", args).status !== 0) throw new Error("pnpm install --offline falhou (corra pnpm plugin:check).");
}

function loadImages() {
  if (!existsSync(IMAGES_DIR)) throw new Error("plugin/docker-images não existe. Corra pnpm plugin:sync com internet.");
  if (!dockerAvailable()) throw new Error("Docker não está a correr: abra o Docker Desktop e repita.");
  const tars = readdirSync(IMAGES_DIR)
    .filter((f) => f.endsWith(".tar"))
    .sort();
  if (!tars.length) throw new Error("Não há imagens em plugin/docker-images. Corra pnpm plugin:sync com internet.");
  for (const tar of tars) {
    console.log(`[docker] docker load ${tar}`);
    if (run("docker", ["load", "-i", join(IMAGES_DIR, tar)]).status !== 0) throw new Error(`docker load ${tar} falhou.`);
  }
}

function main() {
  const args = new Set(process.argv.slice(2));
  try {
    if (!args.has("--skip-pnpm")) installPackages(args.has("--purge"));
    if (!args.has("--skip-images")) loadImages();
  } catch (err) {
    console.error(`\nplugin:install-offline: ${err.message}`);
    process.exit(1);
  }
  console.log("\nplugin:install-offline: concluído. Já pode correr docker compose up -d e pnpm dev.");
}

if (isMain(import.meta.url)) main();
