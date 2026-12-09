import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  SnapshotError,
  assertComposeStackUp,
  assertLocalDevDatabase,
  assertNotProduction,
  buildManifest,
  decryptBuffer,
  encryptBuffer,
  gitignoreCoversDevSnapshots,
  namedVolume,
  packPayload,
  parseArgs,
  parseManifest,
  restoreEnvFile,
  snapshotGarageVolumes,
  unpackPayload,
} from "../../../../scripts/dev-snapshot-lib.mjs";

const tmpDirs: string[] = [];

afterEach(() => {
  while (tmpDirs.length) {
    const d = tmpDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

function mockTmp(prefix: string) {
  const dir = join(process.cwd(), `.tmp-dev-snap-${prefix}-${Date.now()}`);
  mkdirSync(dir, { recursive: true });
  tmpDirs.push(dir);
  return dir;
}

describe("dev-snapshot crypto", () => {
  it("encrypt/decrypt round trip", () => {
    const plain = Buffer.from("olá atletas — dados de teste", "utf8");
    const enc = encryptBuffer(plain, "frase-passe-secreta");
    const dec = decryptBuffer(enc, "frase-passe-secreta");
    expect(dec.equals(plain)).toBe(true);
  });

  it("wrong passphrase fails cleanly", () => {
    const enc = encryptBuffer(Buffer.from("segredo"), "frase-correcta-12");
    expect(() => decryptBuffer(enc, "frase-errada-xxxx")).toThrow(SnapshotError);
    expect(() => decryptBuffer(enc, "frase-errada-xxxx")).toThrow(/frase-passe errada|adulterado/i);
  });

  it("tampered file fails", () => {
    const enc = encryptBuffer(Buffer.from("payload"), "frase-correcta-12");
    const bad = Buffer.from(enc);
    bad[bad.length - 1] ^= 0xff;
    expect(() => decryptBuffer(bad, "frase-correcta-12")).toThrow(SnapshotError);
  });

  it("rejects short passphrase on encrypt", () => {
    expect(() => encryptBuffer(Buffer.from("x"), "short")).toThrow(/8 caracteres/);
  });
});

describe("dev-snapshot manifest and payload", () => {
  it("builds and parses manifest", () => {
    const m = buildManifest({
      createdAt: "2026-04-09T10:00:00.000Z",
      gitCommit: "abc123",
      latestMigration: "PushSubscription1767100000000",
      parts: { postgres: true, garageData: true, garageMeta: true, env: false },
      sizes: { postgres: 10, garageData: 20, garageMeta: 30, env: 0 },
    });
    expect(parseManifest(JSON.stringify(m))).toMatchObject({
      version: 1,
      gitCommit: "abc123",
      parts: { env: false, postgres: true },
    });
    expect(() => parseManifest({ version: 99 })).toThrow(/não suportada/);
  });

  it("packs and unpacks parts", () => {
    const manifest = buildManifest({
      parts: { postgres: true, garageData: true, garageMeta: true, env: true },
      sizes: { postgres: 3, garageData: 3, garageMeta: 3, env: 4 },
      gitCommit: "c0",
      latestMigration: "M1",
    });
    const parts = {
      "postgres.dump": Buffer.from("pg!"),
      "garage_data.tar.gz": Buffer.from("gd!"),
      "garage_meta.tar.gz": Buffer.from("gm!"),
      dotenv: Buffer.from("FAKE_ENV=1\n"),
    };
    const packed = packPayload(manifest, parts);
    const enc = encryptBuffer(packed, "frase-correcta-12");
    const { manifest: m2, parts: p2 } = unpackPayload(decryptBuffer(enc, "frase-correcta-12"));
    expect(m2.gitCommit).toBe("c0");
    expect(p2.dotenv.toString("utf8")).toBe("FAKE_ENV=1\n");
    expect(p2["postgres.dump"].toString()).toBe("pg!");
  });
});

describe("dev-snapshot safety guards", () => {
  it("refuses production", () => {
    expect(() => assertNotProduction({ NODE_ENV: "production" })).toThrow(/production/);
  });

  it("refuses non-local database hosts/ports", () => {
    expect(() => assertLocalDevDatabase("postgresql://vh:x@10.0.0.1:5435/vh_team")).toThrow(
      /não é o Postgres local/,
    );
    expect(() => assertLocalDevDatabase("postgresql://vh:x@127.0.0.1:5432/vh_team")).toThrow(
      /não é o Postgres local/,
    );
    expect(() => assertLocalDevDatabase("postgresql://vh:x@localhost:5435/vh_team")).toThrow(
      /não é o Postgres local/,
    );
    expect(() => assertLocalDevDatabase("postgresql://vh:x@127.0.0.1:5435/vh_team")).not.toThrow();
  });

  it("refuses when compose stack is down", () => {
    const run = (cmd: string, args: string[]) => {
      if (args[0] === "version") return { status: 0, stdout: "28.0.0", stderr: "" };
      return { status: 0, stdout: "", stderr: "" }; // ps -q → empty = not running
    };
    expect(() => assertComposeStackUp(run as never)).toThrow(/pnpm docker:up/);
  });
});

describe("dev-snapshot argument parsing", () => {
  it("parses flags and file", () => {
    expect(parseArgs(["snapshot", "--with-env"])).toMatchObject({
      command: "snapshot",
      withEnv: true,
      yes: false,
    });
    expect(parseArgs(["restore", "x.vhsnap", "--yes", "--overwrite-env"])).toMatchObject({
      command: "restore",
      file: "x.vhsnap",
      yes: true,
      overwriteEnv: true,
    });
    expect(() => parseArgs(["--bogus"])).toThrow(/desconhecido/);
  });
});

describe("dev-snapshot .env overwrite rules", () => {
  it("writes, skips, or backs up with fake .env", () => {
    const dir = mockTmp("env");
    const dest = join(dir, ".env");
    const fake = Buffer.from("SECRET=fake-for-tests-only\n", "utf8");

    expect(
      restoreEnvFile({ destPath: dest, bytes: fake, overwriteEnv: false }),
    ).toBe("written");
    expect(readFileSync(dest, "utf8")).toBe("SECRET=fake-for-tests-only\n");

    expect(
      restoreEnvFile({
        destPath: dest,
        bytes: Buffer.from("SECRET=other\n"),
        overwriteEnv: false,
      }),
    ).toBe("skipped");
    expect(readFileSync(dest, "utf8")).toBe("SECRET=fake-for-tests-only\n");

    expect(
      restoreEnvFile({
        destPath: dest,
        bytes: Buffer.from("SECRET=new\n"),
        overwriteEnv: true,
      }),
    ).toBe("backed-up-and-overwritten");
    expect(readFileSync(`${dest}.bak`, "utf8")).toBe("SECRET=fake-for-tests-only\n");
    expect(readFileSync(dest, "utf8")).toBe("SECRET=new\n");
  });
});

describe("dev-snapshot Garage restart on tar failure", () => {
  it("starts Garage again even when tar fails", () => {
    const calls: string[] = [];
    const run = (cmd: string, args: string[]) => {
      const line = [cmd, ...args].join(" ");
      calls.push(line);
      if (args.includes("tar") || (args.includes("alpine") && args.includes("czf"))) {
        return { status: 1, stdout: "", stderr: "tar boom" };
      }
      if (args[0] === "run" && args.includes("alpine")) {
        return { status: 1, stdout: "", stderr: "tar boom" };
      }
      return { status: 0, stdout: "", stderr: "" };
    };

    const outDir = mockTmp("garage");
    expect(() =>
      snapshotGarageVolumes(run as never, { project: "vh-team-fighters", outDir }),
    ).toThrow(/tar/);

    const joined = calls.join("\n");
    expect(joined).toMatch(/compose .* stop garage/);
    expect(joined).toMatch(/compose .* start garage/);
    const stopIdx = calls.findIndex((c) => /stop garage/.test(c));
    const startIdx = calls.findIndex((c) => /start garage/.test(c));
    expect(stopIdx).toBeGreaterThanOrEqual(0);
    expect(startIdx).toBeGreaterThan(stopIdx);
  });
});

describe("dev-snapshot gitignore", () => {
  it("lists .dev-snapshots/ so snapshot files cannot be staged", () => {
    const fromFile = readFileSync(new URL("../../../../.gitignore", import.meta.url), "utf8");
    expect(gitignoreCoversDevSnapshots(fromFile)).toBe(true);
    expect(fromFile).toMatch(/\.dev-snapshots\//);
  });
});

describe("dev-snapshot volume naming", () => {
  it("prefixes compose project name", () => {
    expect(namedVolume("vh-team-fighters", "garage_data")).toBe(
      "vh-team-fighters_garage_data",
    );
  });
});
