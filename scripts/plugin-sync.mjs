/**
 * pnpm plugin:sync — refresh the offline copy in ./plugin.
 *
 *  1. pnpm store: `pnpm fetch` of pnpm-lock.yaml into plugin/pnpm-store. It runs in a temporary
 *     folder with a copy of the lockfile and the workspace manifests, so the project's own
 *     node_modules (and a running `pnpm dev`) are never touched, and the store is chosen with
 *     --store-dir on the command line only (no .npmrc change).
 *  2. Docker: one `docker save` tarball per image used by compose and the Dockerfiles, plus
 *     images.txt (name:tag@digest). An image is pulled only if it is not local yet (--pull forces
 *     a refresh) and saved again only when its id changed.
 *
 * Usage: pnpm plugin:sync [--skip-store] [--skip-images] [--pull]
 */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  IMAGES_DIR,
  IMAGES_MANIFEST,
  IMAGES_TXT,
  PLUGIN_DIR,
  STORE_DIR,
  dirSize,
  dockerAvailable,
  formatBytes,
  inLockfileCopy,
  isMain,
  projectImages,
  readManifest,
  run,
  tarName,
} from "./plugin-lib.mjs";

function syncStore() {
  console.log(`\n[pnpm] a copiar dependências para ${STORE_DIR}`);
  mkdirSync(STORE_DIR, { recursive: true });
  const res = inLockfileCopy((dir) =>
    run("pnpm", ["fetch", "--store-dir", STORE_DIR, "--reporter", "append-only"], { cwd: dir }),
  );
  if (res.status !== 0) throw new Error("pnpm fetch falhou (ver o erro acima; o plugin:sync precisa de internet).");
  console.log("[pnpm] store atualizada.");
}

function inspect(image) {
  const res = run("docker", ["image", "inspect", image, "--format", "{{.Id}}|{{join .RepoDigests \",\"}}"], {
    capture: true,
  });
  if (res.status !== 0) return null;
  const [id, digests] = res.stdout.trim().split("|");
  return { id, digests: digests ? digests.split(",").filter(Boolean) : [] };
}

/** `postgres:16-alpine` + `postgres@sha256:…` → `postgres:16-alpine@sha256:…`. */
export function pinnedName(image, repoDigests) {
  const repo = image.slice(0, image.lastIndexOf(":") > image.lastIndexOf("/") ? image.lastIndexOf(":") : undefined);
  const match = repoDigests.find((d) => d.startsWith(`${repo}@`)) ?? repoDigests[0];
  const digest = match ? match.slice(match.indexOf("@") + 1) : null;
  return digest ? `${image}@${digest}` : `${image} (sem digest: imagem construída localmente)`;
}

function syncImages(forcePull) {
  console.log(`\n[docker] a guardar imagens em ${IMAGES_DIR}`);
  if (!dockerAvailable()) throw new Error("Docker não está a correr: abra o Docker Desktop e repita.");
  mkdirSync(IMAGES_DIR, { recursive: true });
  const manifest = readManifest();
  const images = projectImages();
  const lines = [];
  const kept = new Set();
  for (const image of images) {
    let info = inspect(image);
    if (!info || forcePull) {
      console.log(`[docker] pull ${image}`);
      if (run("docker", ["pull", image]).status !== 0 && !info) throw new Error(`docker pull ${image} falhou.`);
      info = inspect(image);
    }
    const tar = tarName(image);
    kept.add(tar);
    const tarPath = join(IMAGES_DIR, tar);
    const prev = manifest.images[image];
    if (prev && prev.id === info.id && existsSync(tarPath)) {
      console.log(`[docker] ${image} sem alterações`);
    } else {
      console.log(`[docker] save ${image} → ${tar}`);
      if (run("docker", ["save", "-o", tarPath, image]).status !== 0) throw new Error(`docker save ${image} falhou.`);
    }
    manifest.images[image] = { id: info.id, tar, pinned: pinnedName(image, info.digests) };
    lines.push(manifest.images[image].pinned);
  }
  // Images no longer used by the project: drop their tarballs.
  for (const [image, entry] of Object.entries(manifest.images)) {
    if (images.includes(image)) continue;
    rmSync(join(IMAGES_DIR, entry.tar), { force: true });
    delete manifest.images[image];
  }
  for (const f of readdirSync(IMAGES_DIR)) {
    if (f.endsWith(".tar") && !kept.has(f)) rmSync(join(IMAGES_DIR, f), { force: true });
  }
  writeFileSync(IMAGES_TXT, `${lines.join("\n")}\n`);
  writeFileSync(IMAGES_MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`[docker] ${images.length} imagens; lista em ${IMAGES_TXT}`);
}

function main() {
  const args = new Set(process.argv.slice(2));
  try {
    if (!args.has("--skip-store")) syncStore();
    if (!args.has("--skip-images")) syncImages(args.has("--pull"));
  } catch (err) {
    console.error(`\nplugin:sync: ${err.message}`);
    process.exit(1);
  }
  console.log(`\nplugin/ ocupa ${formatBytes(dirSize(PLUGIN_DIR))}`);
  console.log(`  pnpm-store:    ${formatBytes(dirSize(STORE_DIR))}`);
  console.log(`  docker-images: ${formatBytes(dirSize(IMAGES_DIR))}`);
}

if (isMain(import.meta.url)) main();
