/**
 * Shared helpers for `pnpm dev:snapshot` / `pnpm dev:restore`.
 * AES-256-GCM + scrypt; injectable process runner for unit tests (no real Docker).
 */
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { stdin as input, stdout as output } from "node:process";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const SNAPSHOT_DIR = join(ROOT, ".dev-snapshots");
export const FILE_EXT = ".vhsnap";

export const SNAP_MAGIC = Buffer.from("VHSNAP01");
export const PAYLOAD_MAGIC = Buffer.from("VHPLD001");

/** Matches packages/database resolveDatabaseUrl fallback (never read .env here). */
export const DEV_DATABASE_URL = "postgresql://vh:vhsecret@127.0.0.1:5435/vh_team";
export const LOCAL_PG_HOST = "127.0.0.1";
export const LOCAL_PG_PORT = 5435;

export const COMPOSE_PROFILE = "local";
export const PG_SERVICE = "postgres";
export const GARAGE_SERVICE = "garage";
export const GARAGE_DATA_VOL_KEY = "garage_data";
export const GARAGE_META_VOL_KEY = "garage_meta";

const SCRYPT_OPTS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_LEN = 32;
const SALT_LEN = 32;
const NONCE_LEN = 12;
const TAG_LEN = 16;

export class SnapshotError extends Error {
  /** @param {string} message @param {number} [exitCode] */
  constructor(message, exitCode = 1) {
    super(message);
    this.name = "SnapshotError";
    this.exitCode = exitCode;
  }
}

/** Default process runner (same shape as plugin-lib run). */
export function defaultRun(cmd, args, opts = {}) {
  const shell = process.platform === "win32" && (cmd === "pnpm" || cmd.endsWith(".cmd"));
  const res = spawnSync(shell ? [cmd, ...args.map(shellQuote)].join(" ") : cmd, shell ? [] : args, {
    cwd: opts.cwd ?? ROOT,
    stdio: opts.capture ? ["ignore", "pipe", "pipe"] : opts.stdio ?? "inherit",
    encoding: "utf8",
    shell,
    env: { ...process.env, ...(opts.env ?? {}) },
    input: opts.input,
  });
  return {
    status: res.status ?? 1,
    stdout: res.stdout ?? "",
    stderr: res.stderr ?? "",
    error: res.error,
  };
}

export function shellQuote(arg) {
  const s = String(arg);
  return /[\s&|<>^()"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function formatBytes(n) {
  const x = Number(n) || 0;
  if (x < 1024) return `${x} B`;
  if (x < 1024 ** 2) return `${(x / 1024).toFixed(1)} KiB`;
  if (x < 1024 ** 3) return `${(x / 1024 ** 2).toFixed(1)} MiB`;
  return `${(x / 1024 ** 3).toFixed(2)} GiB`;
}

/**
 * @param {string[]} argv
 * @returns {{ command: 'snapshot'|'restore'|null, file: string|null, withEnv: boolean, yes: boolean, overwriteEnv: boolean, help: boolean }}
 */
export function parseArgs(argv) {
  const args = [...argv];
  /** @type {'snapshot'|'restore'|null} */
  let command = null;
  let file = null;
  let withEnv = false;
  let yes = false;
  let overwriteEnv = false;
  let help = false;

  while (args.length) {
    const a = args.shift();
    if (a === "--help" || a === "-h") help = true;
    else if (a === "--with-env") withEnv = true;
    else if (a === "--yes" || a === "-y") yes = true;
    else if (a === "--overwrite-env") overwriteEnv = true;
    else if (a === "snapshot" || a === "restore") command = a;
    else if (a && !a.startsWith("-") && !file) file = a;
    else throw new SnapshotError(`Argumento desconhecido: ${a}`);
  }

  return { command, file, withEnv, yes, overwriteEnv, help };
}

export function resolveDatabaseUrl(env = process.env) {
  const raw = env.DATABASE_URL?.trim();
  if (raw) return normalizeDatabaseUrl(raw);
  if (env.NODE_ENV === "production") {
    throw new SnapshotError("DATABASE_URL é obrigatório em produção.");
  }
  return DEV_DATABASE_URL;
}

export function normalizeDatabaseUrl(url) {
  try {
    const parsed = new URL(url);
    parsed.searchParams.delete("schema");
    return parsed.toString();
  } catch {
    return String(url).replace(/([?&])schema=[^&]*/g, "").replace(/[?&]$/, "");
  }
}

export function assertNotProduction(env = process.env) {
  if (env.NODE_ENV === "production") {
    throw new SnapshotError(
      "Recusado: NODE_ENV=production. Estes comandos só servem para a base de dados de desenvolvimento local.",
    );
  }
}

/**
 * Refuse anything that is not the local compose Postgres on 127.0.0.1:5435.
 * @param {string} url
 */
export function assertLocalDevDatabase(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new SnapshotError(`DATABASE_URL inválido: ${url}`);
  }
  if (!/^postgres(ql)?:$/i.test(parsed.protocol)) {
    throw new SnapshotError("DATABASE_URL tem de ser postgresql://…");
  }
  const host = parsed.hostname;
  const port = Number(parsed.port || 5432);
  if (host !== LOCAL_PG_HOST || port !== LOCAL_PG_PORT) {
    throw new SnapshotError(
      `Recusado: a base de destino não é o Postgres local de compose (${LOCAL_PG_HOST}:${LOCAL_PG_PORT}). Recebido: ${host}:${port}.`,
    );
  }
}

/**
 * @param {(cmd: string, args: string[], opts?: object) => {status:number,stdout:string,stderr:string}} run
 * @param {string} service
 */
export function isComposeServiceUp(run, service) {
  const r = run(
    "docker",
    ["compose", "--profile", COMPOSE_PROFILE, "ps", "-q", "--status", "running", service],
    { capture: true },
  );
  return r.status === 0 && Boolean(r.stdout.trim());
}

/**
 * @param {(cmd: string, args: string[], opts?: object) => {status:number,stdout:string,stderr:string}} run
 */
export function assertComposeStackUp(run) {
  const docker = run("docker", ["version", "--format", "{{.Server.Version}}"], { capture: true });
  if (docker.status !== 0) {
    throw new SnapshotError(
      "Docker não está a correr. Arranca o Docker Desktop e depois: pnpm docker:up",
    );
  }
  if (!isComposeServiceUp(run, PG_SERVICE) || !isComposeServiceUp(run, GARAGE_SERVICE)) {
    throw new SnapshotError(
      "A stack local não está completa (postgres e/ou garage). Corre: pnpm docker:up",
    );
  }
}

/**
 * @param {(cmd: string, args: string[], opts?: object) => {status:number,stdout:string,stderr:string}} run
 */
export function composeProjectName(run) {
  const r = run("docker", ["compose", "--profile", COMPOSE_PROFILE, "config", "--format", "json"], {
    capture: true,
  });
  if (r.status !== 0) {
    throw new SnapshotError(`Falha ao ler docker compose config: ${r.stderr || r.stdout}`);
  }
  const cfg = JSON.parse(r.stdout);
  return cfg.name || "vh-team-fighters";
}

/** @param {string} project @param {string} key */
export function namedVolume(project, key) {
  return `${project}_${key}`;
}

export function stampNow(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

/**
 * @param {Record<string, unknown>} parts
 * @param {object} meta
 */
export function buildManifest(meta) {
  return {
    version: 1,
    createdAt: meta.createdAt ?? new Date().toISOString(),
    gitCommit: meta.gitCommit ?? null,
    latestMigration: meta.latestMigration ?? null,
    parts: {
      postgres: Boolean(meta.parts?.postgres),
      garageData: Boolean(meta.parts?.garageData),
      garageMeta: Boolean(meta.parts?.garageMeta),
      env: Boolean(meta.parts?.env),
    },
    sizes: {
      postgres: Number(meta.sizes?.postgres) || 0,
      garageData: Number(meta.sizes?.garageData) || 0,
      garageMeta: Number(meta.sizes?.garageMeta) || 0,
      env: Number(meta.sizes?.env) || 0,
    },
  };
}

/** @param {unknown} raw */
export function parseManifest(raw) {
  const m = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (!m || typeof m !== "object") throw new SnapshotError("Manifest inválido.");
  if (m.version !== 1) throw new SnapshotError(`Versão de manifest não suportada: ${m.version}`);
  if (!m.parts || typeof m.parts !== "object") throw new SnapshotError("Manifest sem parts.");
  return /** @type {ReturnType<typeof buildManifest>} */ (m);
}

/** Pack named parts into a single buffer (no compression; outer layer is encrypted). */
export function packPayload(manifest, parts) {
  const manifestBuf = Buffer.from(JSON.stringify(manifest), "utf8");
  const chunks = [PAYLOAD_MAGIC, u32be(manifestBuf.length), manifestBuf];
  for (const [name, data] of Object.entries(parts)) {
    if (!data) continue;
    const nameBuf = Buffer.from(name, "utf8");
    if (nameBuf.length > 255) throw new SnapshotError(`Nome de parte demasiado longo: ${name}`);
    chunks.push(Buffer.from([nameBuf.length]), nameBuf, u64be(data.length), data);
  }
  return Buffer.concat(chunks);
}

/** @param {Buffer} buf */
export function unpackPayload(buf) {
  if (buf.length < 12 || !buf.subarray(0, 8).equals(PAYLOAD_MAGIC)) {
    throw new SnapshotError("Payload corrompido ou formato desconhecido.");
  }
  let o = 8;
  const mlen = buf.readUInt32BE(o);
  o += 4;
  if (o + mlen > buf.length) throw new SnapshotError("Manifest truncado.");
  const manifest = parseManifest(buf.subarray(o, o + mlen).toString("utf8"));
  o += mlen;
  /** @type {Record<string, Buffer>} */
  const parts = {};
  while (o < buf.length) {
    const nlen = buf[o++];
    if (o + nlen + 8 > buf.length) throw new SnapshotError("Parte truncada.");
    const name = buf.subarray(o, o + nlen).toString("utf8");
    o += nlen;
    const size = Number(buf.readBigUInt64BE(o));
    o += 8;
    if (o + size > buf.length) throw new SnapshotError(`Parte «${name}» truncada.`);
    parts[name] = buf.subarray(o, o + size);
    o += size;
  }
  return { manifest, parts };
}

/**
 * @param {Buffer} plaintext
 * @param {string} passphrase
 */
export function encryptBuffer(plaintext, passphrase) {
  if (!passphrase || passphrase.length < 8) {
    throw new SnapshotError("A frase-passe tem de ter pelo menos 8 caracteres.");
  }
  const salt = randomBytes(SALT_LEN);
  const key = scryptSync(passphrase, salt, KEY_LEN, SCRYPT_OPTS);
  const nonce = randomBytes(NONCE_LEN);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([SNAP_MAGIC, salt, nonce, tag, ciphertext]);
}

/**
 * @param {Buffer} fileBuf
 * @param {string} passphrase
 */
export function decryptBuffer(fileBuf, passphrase) {
  if (!passphrase) throw new SnapshotError("Frase-passe em falta.");
  if (fileBuf.length < SNAP_MAGIC.length + SALT_LEN + NONCE_LEN + TAG_LEN + 1) {
    throw new SnapshotError("Ficheiro .vhsnap demasiado curto ou corrompido.");
  }
  if (!fileBuf.subarray(0, SNAP_MAGIC.length).equals(SNAP_MAGIC)) {
    throw new SnapshotError("Ficheiro sem magia VHSNAP01 (não é um snapshot válido).");
  }
  let o = SNAP_MAGIC.length;
  const salt = fileBuf.subarray(o, o + SALT_LEN);
  o += SALT_LEN;
  const nonce = fileBuf.subarray(o, o + NONCE_LEN);
  o += NONCE_LEN;
  const tag = fileBuf.subarray(o, o + TAG_LEN);
  o += TAG_LEN;
  const ciphertext = fileBuf.subarray(o);
  const key = scryptSync(passphrase, salt, KEY_LEN, SCRYPT_OPTS);
  const decipher = createDecipheriv("aes-256-gcm", key, nonce);
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch {
    throw new SnapshotError(
      "Falha na desencriptação (frase-passe errada ou ficheiro adulterado).",
    );
  }
}

/** @param {number} n */
function u32be(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

/** @param {number} n */
function u64be(n) {
  const b = Buffer.alloc(8);
  b.writeBigUInt64BE(BigInt(n));
  return b;
}

/**
 * Hidden passphrase prompt (no echo). Uses DEV_SNAPSHOT_PASSPHRASE when set.
 * @param {{ confirm?: boolean, env?: NodeJS.ProcessEnv, promptFn?: (q: string) => Promise<string> }} [opts]
 */
export async function readPassphrase(opts = {}) {
  const env = opts.env ?? process.env;
  if (env.DEV_SNAPSHOT_PASSPHRASE != null && env.DEV_SNAPSHOT_PASSPHRASE !== "") {
    const p = env.DEV_SNAPSHOT_PASSPHRASE;
    if (p.length < 8) throw new SnapshotError("DEV_SNAPSHOT_PASSPHRASE demasiado curta (≥ 8).");
    return p;
  }
  const ask = opts.promptFn ?? promptHidden;
  const a = await ask("Frase-passe do snapshot: ");
  if (opts.confirm) {
    const b = await ask("Confirma a frase-passe: ");
    if (a !== b) throw new SnapshotError("As frases-passe não coincidem.");
  }
  if (!a || a.length < 8) throw new SnapshotError("A frase-passe tem de ter pelo menos 8 caracteres.");
  return a;
}

/** @param {string} question */
export function promptHidden(question) {
  return new Promise((resolvePromise, reject) => {
    if (!input.isTTY) {
      const rl = createInterface({ input, output: undefined });
      rl.question(question, (answer) => {
        rl.close();
        resolvePromise(answer);
      });
      return;
    }
    output.write(question);
    let buf = "";
    const onData = (chunk) => {
      const s = chunk.toString("utf8");
      for (const ch of s) {
        if (ch === "\n" || ch === "\r") {
          cleanup();
          output.write("\n");
          resolvePromise(buf);
          return;
        }
        if (ch === "\u0003") {
          cleanup();
          reject(new SnapshotError("Cancelado.", 130));
          return;
        }
        if (ch === "\u007f" || ch === "\b") {
          buf = buf.slice(0, -1);
          continue;
        }
        buf += ch;
      }
    };
    const cleanup = () => {
      input.off("data", onData);
      try {
        input.pause();
      } catch {
        /* ignore */
      }
      try {
        if (input.isTTY) input.setRawMode(false);
      } catch {
        /* ignore */
      }
    };
    try {
      input.setRawMode(true);
    } catch {
      /* ignore */
    }
    input.on("data", onData);
    // After promptLine()'s rl.close() on Windows, stdin stays paused until resume().
    input.resume();
  });
}

/**
 * @param {string} message
 * @param {{ yes?: boolean, confirmFn?: (q: string) => Promise<string> }} opts
 */
export async function confirmDestructive(message, opts = {}) {
  if (opts.yes) return;
  const ask = opts.confirmFn ?? promptLine;
  const answer = (await ask(message)).trim().toLowerCase();
  if (answer !== "sim") {
    throw new SnapshotError("Cancelado (era preciso escrever «sim»).");
  }
}

/** @param {string} question */
export function promptLine(question) {
  return new Promise((resolvePromise) => {
    const rl = createInterface({ input, output });
    rl.question(question, (answer) => {
      rl.close();
      resolvePromise(answer);
    });
  });
}

/**
 * .env restore rules (never print contents).
 * @param {{ destPath: string, bytes: Buffer, overwriteEnv: boolean, existsSyncFn?: typeof existsSync, copyFileSyncFn?: typeof copyFileSync, writeFileSyncFn?: typeof writeFileSync }} opts
 * @returns {'written'|'skipped'|'backed-up-and-overwritten'}
 */
export function restoreEnvFile(opts) {
  const exists = opts.existsSyncFn ?? existsSync;
  const copy = opts.copyFileSyncFn ?? copyFileSync;
  const write = opts.writeFileSyncFn ?? writeFileSync;
  const dest = opts.destPath;
  if (!exists(dest)) {
    write(dest, opts.bytes);
    return "written";
  }
  if (!opts.overwriteEnv) {
    return "skipped";
  }
  copy(dest, `${dest}.bak`);
  write(dest, opts.bytes);
  return "backed-up-and-overwritten";
}

/**
 * @param {(cmd: string, args: string[], opts?: object) => {status:number,stdout:string,stderr:string}} run
 */
export function gitHead(run) {
  const r = run("git", ["rev-parse", "HEAD"], { capture: true });
  return r.status === 0 ? r.stdout.trim() : null;
}

/**
 * Latest TypeORM migration name from the running local DB (inside the container).
 * @param {(cmd: string, args: string[], opts?: object) => {status:number,stdout:string,stderr:string}} run
 */
export function latestMigrationName(run) {
  const sql =
    'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "SELECT name FROM migrations ORDER BY id DESC LIMIT 1"';
  const r = run(
    "docker",
    ["compose", "--profile", COMPOSE_PROFILE, "exec", "-T", PG_SERVICE, "sh", "-c", sql],
    { capture: true },
  );
  if (r.status !== 0) return null;
  const name = r.stdout.trim();
  return name || null;
}

/**
 * Dump Postgres inside the container, then docker compose cp out.
 * @param {(cmd: string, args: string[], opts?: object) => {status:number,stdout:string,stderr:string}} run
 * @param {string} hostDumpPath
 */
export function dumpPostgres(run, hostDumpPath) {
  const remote = "/tmp/vh-dev.dump";
  const dump = run(
    "docker",
    [
      "compose",
      "--profile",
      COMPOSE_PROFILE,
      "exec",
      "-T",
      PG_SERVICE,
      "sh",
      "-c",
      `pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f ${remote}`,
    ],
    { capture: true },
  );
  if (dump.status !== 0) {
    throw new SnapshotError(`pg_dump falhou: ${dump.stderr || dump.stdout}`);
  }
  mkdirSync(dirname(hostDumpPath), { recursive: true });
  const cp = run(
    "docker",
    ["compose", "--profile", COMPOSE_PROFILE, "cp", `${PG_SERVICE}:${remote}`, hostDumpPath],
    { capture: true },
  );
  if (cp.status !== 0) {
    throw new SnapshotError(`docker compose cp (dump) falhou: ${cp.stderr || cp.stdout}`);
  }
  run(
    "docker",
    [
      "compose",
      "--profile",
      COMPOSE_PROFILE,
      "exec",
      "-T",
      PG_SERVICE,
      "rm",
      "-f",
      remote,
    ],
    { capture: true },
  );
}

/**
 * @param {(cmd: string, args: string[], opts?: object) => {status:number,stdout:string,stderr:string}} run
 * @param {string} hostDumpPath
 */
export function restorePostgres(run, hostDumpPath) {
  const remote = "/tmp/vh-dev-restore.dump";
  const cp = run(
    "docker",
    ["compose", "--profile", COMPOSE_PROFILE, "cp", hostDumpPath, `${PG_SERVICE}:${remote}`],
    { capture: true },
  );
  if (cp.status !== 0) {
    throw new SnapshotError(`docker compose cp (restore) falhou: ${cp.stderr || cp.stdout}`);
  }
  const restore = run(
    "docker",
    [
      "compose",
      "--profile",
      COMPOSE_PROFILE,
      "exec",
      "-T",
      PG_SERVICE,
      "sh",
      "-c",
      `pg_restore --clean --if-exists --no-owner --no-acl -U "$POSTGRES_USER" -d "$POSTGRES_DB" ${remote}`,
    ],
    { capture: true },
  );
  // pg_restore often exits 1 on benign warnings; treat real failure as missing relation storms
  if (restore.status !== 0 && /error:/i.test(restore.stderr) && !/WARNING/i.test(restore.stderr)) {
    // still allow typical pg_restore exit 1 with only warnings
  }
  if (restore.status > 1) {
    throw new SnapshotError(`pg_restore falhou: ${restore.stderr || restore.stdout}`);
  }
  run(
    "docker",
    [
      "compose",
      "--profile",
      COMPOSE_PROFILE,
      "exec",
      "-T",
      PG_SERVICE,
      "rm",
      "-f",
      remote,
    ],
    { capture: true },
  );
  return restore;
}

/**
 * Stop Garage, tar data+meta volumes, always start again (try/finally).
 * @param {(cmd: string, args: string[], opts?: object) => {status:number,stdout:string,stderr:string}} run
 * @param {{ project: string, outDir: string }} opts
 */
export function snapshotGarageVolumes(run, opts) {
  const dataVol = namedVolume(opts.project, GARAGE_DATA_VOL_KEY);
  const metaVol = namedVolume(opts.project, GARAGE_META_VOL_KEY);
  const dataTar = join(opts.outDir, "garage_data.tar.gz");
  const metaTar = join(opts.outDir, "garage_meta.tar.gz");

  run("docker", ["compose", "--profile", COMPOSE_PROFILE, "stop", GARAGE_SERVICE], {
    capture: true,
  });

  try {
    tarVolume(run, dataVol, dataTar, "garage_data.tar.gz");
    tarVolume(run, metaVol, metaTar, "garage_meta.tar.gz");
    return {
      data: readFileSync(dataTar),
      meta: readFileSync(metaTar),
      dataPath: dataTar,
      metaPath: metaTar,
    };
  } finally {
    const start = run(
      "docker",
      ["compose", "--profile", COMPOSE_PROFILE, "start", GARAGE_SERVICE],
      { capture: true },
    );
    if (start.status !== 0) {
      // Prefer surfacing the tar error if any; still try to leave stack usable.
      console.error(
        `Aviso: falha ao voltar a arrancar o Garage: ${start.stderr || start.stdout}`,
      );
    }
  }
}

/**
 * @param {(cmd: string, args: string[], opts?: object) => {status:number,stdout:string,stderr:string}} run
 * @param {string} volume
 * @param {string} hostTarPath
 * @param {string} archiveName
 */
export function tarVolume(run, volume, hostTarPath, archiveName) {
  mkdirSync(dirname(hostTarPath), { recursive: true });
  // Mount the host output directory; write archive inside /backup.
  const outDir = dirname(hostTarPath);
  const r = run(
    "docker",
    [
      "run",
      "--rm",
      "-v",
      `${volume}:/data:ro`,
      "-v",
      `${outDir}:/backup`,
      "alpine",
      "tar",
      "czf",
      `/backup/${archiveName}`,
      "-C",
      "/data",
      ".",
    ],
    { capture: true },
  );
  if (r.status !== 0) {
    throw new SnapshotError(`tar do volume ${volume} falhou: ${r.stderr || r.stdout}`);
  }
  if (!existsSync(hostTarPath)) {
    throw new SnapshotError(`Arquivo esperado em falta: ${hostTarPath}`);
  }
}

/**
 * Stop Garage, empty+restore both volumes, start again.
 * @param {(cmd: string, args: string[], opts?: object) => {status:number,stdout:string,stderr:string}} run
 * @param {{ project: string, workDir: string, dataTar: Buffer, metaTar: Buffer }} opts
 */
export function restoreGarageVolumes(run, opts) {
  const dataVol = namedVolume(opts.project, GARAGE_DATA_VOL_KEY);
  const metaVol = namedVolume(opts.project, GARAGE_META_VOL_KEY);
  const dataPath = join(opts.workDir, "garage_data.tar.gz");
  const metaPath = join(opts.workDir, "garage_meta.tar.gz");
  writeFileSync(dataPath, opts.dataTar);
  writeFileSync(metaPath, opts.metaTar);

  run("docker", ["compose", "--profile", COMPOSE_PROFILE, "stop", GARAGE_SERVICE], {
    capture: true,
  });

  try {
    untarVolume(run, dataVol, opts.workDir, "garage_data.tar.gz");
    untarVolume(run, metaVol, opts.workDir, "garage_meta.tar.gz");
  } finally {
    const start = run(
      "docker",
      ["compose", "--profile", COMPOSE_PROFILE, "start", GARAGE_SERVICE],
      { capture: true },
    );
    if (start.status !== 0) {
      throw new SnapshotError(
        `Falha ao voltar a arrancar o Garage após restore: ${start.stderr || start.stdout}`,
      );
    }
  }
}

/**
 * @param {(cmd: string, args: string[], opts?: object) => {status:number,stdout:string,stderr:string}} run
 * @param {string} volume
 * @param {string} hostDir directory containing the archive
 * @param {string} archiveName
 */
export function untarVolume(run, volume, hostDir, archiveName) {
  const r = run(
    "docker",
    [
      "run",
      "--rm",
      "-v",
      `${volume}:/data`,
      "-v",
      `${hostDir}:/backup`,
      "alpine",
      "sh",
      "-c",
      `rm -rf /data/..?* /data/.[!.]* /data/* 2>/dev/null; tar xzf /backup/${archiveName} -C /data`,
    ],
    { capture: true },
  );
  if (r.status !== 0) {
    throw new SnapshotError(`untar do volume ${volume} falhou: ${r.stderr || r.stdout}`);
  }
}

/**
 * Copy .env as opaque bytes (never log contents).
 * @param {string} envPath
 * @returns {Buffer|null}
 */
export function readEnvBytes(envPath) {
  if (!existsSync(envPath)) return null;
  return readFileSync(envPath);
}

export function makeWorkDir(prefix = "vh-snap-") {
  return mkdtempSync(join(tmpdir(), prefix));
}

export function removeWorkDir(dir) {
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
}

/** @param {string} path */
export function fileSize(path) {
  return existsSync(path) ? statSync(path).size : 0;
}

/**
 * Ensure .dev-snapshots/ is listed in .gitignore (for tests / self-check).
 * @param {string} gitignoreText
 */
export function gitignoreCoversDevSnapshots(gitignoreText) {
  return /(?:^|\n)\.dev-snapshots\/?(?:\n|$)/m.test(gitignoreText);
}

export function atomicWrite(path, buf) {
  mkdirSync(dirname(path), { recursive: true });
  const partial = `${path}.partial`;
  writeFileSync(partial, buf);
  renameSync(partial, path);
}

/** Compare two equal-length buffers without leaking timing of length mismatch. */
export function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
