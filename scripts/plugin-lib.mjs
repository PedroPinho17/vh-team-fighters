/**
 * Shared helpers for the offline copy in ./plugin (pnpm plugin:sync / install-offline / check).
 * No dependencies: plain Node (fs, child_process, crypto) so it also runs with no internet.
 */
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const PLUGIN_DIR = join(ROOT, "plugin");
export const STORE_DIR = join(PLUGIN_DIR, "pnpm-store");
export const IMAGES_DIR = join(PLUGIN_DIR, "docker-images");
export const IMAGES_TXT = join(IMAGES_DIR, "images.txt");
export const IMAGES_MANIFEST = join(IMAGES_DIR, "manifest.json");

/** Store layout of the pnpm in package.json (pnpm 9 → v3). */
export const STORE_VERSION = "v3";

/** Compose files and Dockerfiles whose images the project needs. */
export const COMPOSE_FILES = ["docker-compose.yml", "docker-compose.prod.yml", "docker-compose.ci-smoke.yml"];
export const DOCKERFILES = ["apps/api/Dockerfile", "apps/web/Dockerfile"];

// ── Docker images ────────────────────────────────────────────────────────────

/** `image:` values of a compose file (no YAML parser needed for this shape). */
export function imagesFromCompose(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*image:\s*["']?([^"'\s#]+)["']?\s*(?:#.*)?$/.exec(line);
    if (m && !m[1].includes("${")) out.push(m[1]);
  }
  return out;
}

/** Base images of a Dockerfile (`FROM x [AS y]`), skipping earlier stages and scratch. */
export function imagesFromDockerfile(text) {
  const stages = new Set();
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*FROM\s+(?:--platform=\S+\s+)?(\S+)(?:\s+AS\s+(\S+))?/i.exec(line);
    if (!m) continue;
    const image = m[1];
    if (!stages.has(image.toLowerCase()) && image !== "scratch" && !image.includes("$")) out.push(image);
    if (m[2]) stages.add(m[2].toLowerCase());
  }
  return out;
}

/** Every image used to run (compose) and build (Dockerfiles) the project, sorted, unique. */
export function projectImages(root = ROOT) {
  const all = new Set();
  for (const f of COMPOSE_FILES) {
    const p = join(root, f);
    if (existsSync(p)) for (const img of imagesFromCompose(readFileSync(p, "utf8"))) all.add(withTag(img));
  }
  for (const f of DOCKERFILES) {
    const p = join(root, f);
    if (existsSync(p)) for (const img of imagesFromDockerfile(readFileSync(p, "utf8"))) all.add(withTag(img));
  }
  return [...all].sort();
}

/** `redis` → `redis:latest` (docker's default), digests kept as they are. */
export function withTag(image) {
  if (image.includes("@")) return image;
  const lastSlash = image.lastIndexOf("/");
  return image.slice(lastSlash + 1).includes(":") ? image : `${image}:latest`;
}

/** One tarball per image: `dxflrs/garage:v2.3.0` → `dxflrs_garage_v2.3.0.tar`. */
export function tarName(image) {
  return `${image.replace(/[/:@]/g, "_")}.tar`;
}

// ── pnpm lockfile ────────────────────────────────────────────────────────────

/**
 * Packages of a lockfile v9 (`packages:` section): name@version, integrity (if any), the
 * resolution kind and the os / cpu / libc limits.
 */
export function lockPackages(text) {
  const lines = text.split(/\r?\n/);
  const out = [];
  let inPackages = false;
  let cur = null;
  const flush = () => {
    if (cur) out.push(cur);
    cur = null;
  };
  const list = (v) =>
    v
      .replace(/^\[|\]$/g, "")
      .split(",")
      .map((s) => s.trim().replace(/^['"]|['"]$/g, ""))
      .filter(Boolean);
  for (const line of lines) {
    if (/^\S/.test(line)) {
      flush();
      inPackages = line.startsWith("packages:");
      continue;
    }
    if (!inPackages) continue;
    const key = /^ {2}(?! )(['"]?)(.+)\1:\s*$/.exec(line);
    if (key) {
      flush();
      cur = { id: key[2], integrity: null, kind: "registry", os: null, cpu: null, libc: null };
      continue;
    }
    if (!cur) continue;
    const res = /^ {4}resolution:\s*\{(.*)\}\s*$/.exec(line);
    if (res) {
      const integrity = /integrity:\s*([^,}\s]+)/.exec(res[1]);
      cur.integrity = integrity ? integrity[1] : null;
      if (/\btype:\s*git\b/.test(res[1]) || /\bcommit:/.test(res[1])) cur.kind = "git";
      else if (/\btarball:/.test(res[1])) cur.kind = "tarball";
      else if (/\bdirectory:/.test(res[1])) cur.kind = "directory";
      continue;
    }
    const field = /^ {4}(os|cpu|libc):\s*(\[.*\])\s*$/.exec(line);
    if (field) cur[field[1]] = list(field[2]);
  }
  flush();
  return out;
}

/** npm-style os / cpu / libc match ("!x" excludes x). */
function matches(allowed, value) {
  if (!allowed || allowed.length === 0) return true;
  if (value == null) return true;
  const neg = allowed.filter((a) => a.startsWith("!")).map((a) => a.slice(1));
  const pos = allowed.filter((a) => !a.startsWith("!"));
  if (neg.includes(value)) return false;
  return pos.length === 0 || pos.includes(value);
}

/** glibc / musl on Linux, null elsewhere (libc limits only apply on Linux). */
export function currentLibc() {
  if (process.platform !== "linux") return null;
  const report = process.report?.getReport?.();
  return report?.header?.glibcVersionRuntime ? "glibc" : "musl";
}

/** Would pnpm install this package on this machine? */
export function installableHere(pkg, platform = process.platform, arch = process.arch, libc = currentLibc()) {
  return matches(pkg.os, platform) && matches(pkg.cpu, arch) && (platform !== "linux" || matches(pkg.libc, libc));
}

/** Store index file of a package with an sha512 integrity (pnpm 9 store, layout v3). */
export function storeIndexPath(storeDir, integrity) {
  const m = /^sha512-(.+)$/.exec(integrity ?? "");
  if (!m) return null;
  const hex = Buffer.from(m[1], "base64").toString("hex");
  return join(storeDir, STORE_VERSION, "files", hex.slice(0, 2), `${hex.slice(2)}-index.json`);
}

/** Files pnpm needs to install from the lockfile: lockfile, workspace file, every package.json. */
export function lockfileInputs(root = ROOT) {
  const files = ["pnpm-lock.yaml", "pnpm-workspace.yaml", "package.json"];
  for (const group of ["apps", "packages"]) {
    const dir = join(root, group);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)) {
      if (existsSync(join(dir, name, "package.json"))) files.push(`${group}/${name}/package.json`);
    }
  }
  return files.filter((f) => existsSync(join(root, f)));
}

/**
 * Run fn(dir) in a temporary copy of the lockfile inputs, so the project's own node_modules
 * (and a running pnpm dev) are never touched. The copy is removed afterwards.
 */
export function inLockfileCopy(fn) {
  const tmp = mkdtempSync(join(tmpdir(), "vh-plugin-"));
  try {
    for (const f of lockfileInputs()) cpSync(join(ROOT, f), join(tmp, f), { recursive: true });
    return fn(tmp);
  } finally {
    rmSync(tmp, { recursive: true, force: true, maxRetries: 3 });
  }
}

// ── misc ─────────────────────────────────────────────────────────────────────

/** Run a command, inheriting the terminal unless `capture` is set. */
export function run(cmd, args, opts = {}) {
  // On Windows pnpm is a .cmd shim and needs a shell: quote paths with spaces ourselves.
  const shell = process.platform === "win32" && cmd === "pnpm";
  const res = spawnSync(shell ? [cmd, ...args.map(shellQuote)].join(" ") : cmd, shell ? [] : args, {
    cwd: opts.cwd ?? ROOT,
    stdio: opts.capture ? ["ignore", "pipe", "pipe"] : "inherit",
    encoding: "utf8",
    shell,
    env: { ...process.env, ...(opts.env ?? {}) },
  });
  return { status: res.status ?? 1, stdout: res.stdout ?? "", stderr: res.stderr ?? "", error: res.error };
}

/** cmd.exe argument: wrapped in double quotes when it has spaces or shell characters. */
export function shellQuote(arg) {
  const s = String(arg);
  return /[\s&|<>^()"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function dockerAvailable() {
  return run("docker", ["version", "--format", "{{.Server.Version}}"], { capture: true }).status === 0;
}

export function dirSize(path) {
  if (!existsSync(path)) return 0;
  let total = 0;
  const stack = [path];
  while (stack.length) {
    const p = stack.pop();
    let st;
    try {
      st = statSync(p);
    } catch {
      continue;
    }
    if (st.isDirectory()) {
      for (const entry of readdirSync(p)) stack.push(join(p, entry));
    } else {
      total += st.size;
    }
  }
  return total;
}

export function formatBytes(n) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(i === 0 ? 0 : 1).replace(".", ",")} ${units[i]}`;
}

export function readManifest() {
  try {
    return JSON.parse(readFileSync(IMAGES_MANIFEST, "utf8"));
  } catch {
    return { images: {} };
  }
}

/** True when the module is run directly (node scripts/x.mjs), not imported by a test. */
export function isMain(importMetaUrl) {
  if (!process.argv[1]) return false;
  return resolve(fileURLToPath(importMetaUrl)) === resolve(process.argv[1]);
}
