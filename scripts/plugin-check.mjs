/**
 * pnpm plugin:check — is the offline copy in ./plugin complete?
 *
 * 1. pnpm: a trial `pnpm install --offline --frozen-lockfile` from plugin/pnpm-store, in a
 *    temporary copy of the lockfile (the project's node_modules is not touched). This is the
 *    real test: pnpm itself decides which packages this machine needs. A scan of
 *    pnpm-lock.yaml lists the packages absent from the store.
 * 2. Docker: every image used by compose / the Dockerfiles has its tarball, is listed in
 *    images.txt and is loaded in Docker (when Docker is running).
 * Exit 1 if anything is missing.
 *
 * Usage: pnpm plugin:check [--no-docker] [--quick]   (--quick: lockfile scan only, no trial install)
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  IMAGES_DIR,
  IMAGES_TXT,
  ROOT,
  STORE_DIR,
  dockerAvailable,
  inLockfileCopy,
  installableHere,
  isMain,
  lockPackages,
  projectImages,
  run,
  storeIndexPath,
  tarName,
} from "./plugin-lib.mjs";

/** Lockfile packages missing from the store (only those installable on this machine). */
export function missingPackages(lockText, storeDir, opts = {}) {
  const exists = opts.exists ?? existsSync;
  const missing = [];
  let checked = 0;
  for (const pkg of lockPackages(lockText)) {
    if (!installableHere(pkg, opts.platform, opts.arch, opts.libc)) continue;
    if (pkg.kind === "directory") continue; // workspace / local folders: nothing to download
    checked += 1;
    const index = storeIndexPath(storeDir, pkg.integrity);
    if (!index || !exists(index)) missing.push(pkg.id);
  }
  return { checked, missing };
}

/** Images without a tarball or without a line in images.txt. */
export function missingImageFiles(images, imagesDir, imagesTxt, opts = {}) {
  const exists = opts.exists ?? existsSync;
  const listed = imagesTxt
    .split(/\r?\n/)
    .map((l) => l.trim().split(/[@\s]/)[0])
    .filter(Boolean);
  const missing = [];
  for (const image of images) {
    if (!exists(join(imagesDir, tarName(image)))) missing.push(`${image} (sem ${tarName(image)})`);
    else if (!listed.includes(image)) missing.push(`${image} (não está em images.txt)`);
  }
  return missing;
}

/** pnpm install --offline from the plugin store, in a throwaway copy: true when it works. */
function trialInstall() {
  const res = inLockfileCopy((dir) =>
    run(
      "pnpm",
      ["install", "--offline", "--frozen-lockfile", "--ignore-scripts", "--store-dir", STORE_DIR, "--reporter", "silent"],
      { cwd: dir, capture: true },
    ),
  );
  return { ok: res.status === 0, output: `${res.stdout}\n${res.stderr}`.trim() };
}

function main() {
  const noDocker = process.argv.includes("--no-docker");
  const quick = process.argv.includes("--quick");
  let failed = false;

  const lock = readFileSync(join(ROOT, "pnpm-lock.yaml"), "utf8");
  const { checked, missing } = missingPackages(lock, STORE_DIR);
  if (quick) {
    if (missing.length) {
      failed = true;
      console.error(`[pnpm] faltam ${missing.length} de ${checked} pacotes em plugin/pnpm-store:`);
      for (const id of missing.slice(0, 20)) console.error(`  - ${id}`);
      if (missing.length > 20) console.error(`  … e mais ${missing.length - 20}`);
    } else {
      console.log(`[pnpm] ${checked} pacotes presentes em plugin/pnpm-store`);
    }
  } else if (!existsSync(join(STORE_DIR, "v3"))) {
    failed = true;
    console.error("[pnpm] plugin/pnpm-store está vazio");
  } else {
    console.log("[pnpm] a testar pnpm install --offline numa cópia temporária…");
    const trial = trialInstall();
    if (trial.ok) {
      console.log(`[pnpm] instalação offline OK (${checked - missing.length} de ${checked} pacotes do lockfile na store)`);
      if (missing.length) {
        console.log(`[pnpm] ${missing.length} pacotes opcionais não usados neste sistema ficam de fora (ex.: ${missing.slice(0, 3).join(", ")})`);
      }
    } else {
      failed = true;
      console.error("[pnpm] a instalação offline falha:");
      console.error(trial.output.split(/\r?\n/).slice(-15).join("\n"));
      if (missing.length) console.error(`[pnpm] pacotes em falta na store: ${missing.slice(0, 20).join(", ")}`);
    }
  }

  const images = projectImages();
  const txt = existsSync(IMAGES_TXT) ? readFileSync(IMAGES_TXT, "utf8") : "";
  const missingFiles = missingImageFiles(images, IMAGES_DIR, txt);
  if (missingFiles.length) {
    failed = true;
    console.error("[docker] faltam ficheiros em plugin/docker-images:");
    for (const m of missingFiles) console.error(`  - ${m}`);
  } else {
    console.log(`[docker] ${images.length} imagens guardadas em plugin/docker-images`);
  }

  if (!noDocker) {
    if (!dockerAvailable()) {
      failed = true;
      console.error("[docker] Docker não está a correr (use --no-docker para verificar só os ficheiros)");
    } else {
      const notLoaded = images.filter((img) => run("docker", ["image", "inspect", img], { capture: true }).status !== 0);
      if (notLoaded.length) {
        failed = true;
        console.error("[docker] imagens não carregadas no Docker (corra pnpm plugin:install-offline):");
        for (const img of notLoaded) console.error(`  - ${img}`);
      } else {
        console.log("[docker] todas as imagens estão carregadas no Docker");
      }
    }
  }

  if (failed) {
    console.error("\nplugin:check: incompleto. Com internet, corra pnpm plugin:sync.");
    process.exit(1);
  }
  console.log("\nplugin:check: tudo presente.");
}

if (isMain(import.meta.url)) main();
