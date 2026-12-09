import { describe, expect, it } from "vitest";
import { missingImageFiles, missingPackages } from "../../../../scripts/plugin-check.mjs";
import { installedStoreDir, sameStore } from "../../../../scripts/plugin-install-offline.mjs";
import {
  formatBytes,
  imagesFromCompose,
  imagesFromDockerfile,
  installableHere,
  lockPackages,
  shellQuote,
  storeIndexPath,
  tarName,
  withTag,
} from "../../../../scripts/plugin-lib.mjs";
import { pinnedName } from "../../../../scripts/plugin-sync.mjs";

const LOCK = [
  "lockfileVersion: '9.0'",
  "",
  "importers:",
  "  .:",
  "    devDependencies:",
  "      turbo:",
  "        specifier: ^2.0.0",
  "",
  "packages:",
  "",
  "  '@esbuild/win32-x64@0.25.0':",
  "    resolution: {integrity: sha512-AAAA}",
  "    engines: {node: '>=18'}",
  "    cpu: [x64]",
  "    os: [win32]",
  "",
  "  '@esbuild/linux-x64@0.25.0':",
  "    resolution: {integrity: sha512-BBBB}",
  "    cpu: [x64]",
  "    os: [linux]",
  "",
  "  zod@3.24.0:",
  "    resolution: {integrity: sha512-CCCC}",
  "",
  "  local-thing@file:vendor/x:",
  "    resolution: {directory: vendor/x, type: directory}",
  "",
  "snapshots:",
  "",
  "  zod@3.24.0: {}",
  "",
].join("\n");

describe("plugin scripts", () => {
  it("reads image names from compose files and Dockerfiles", () => {
    const compose = [
      "services:",
      "  db:",
      "    image: postgres:16-alpine",
      '  mail:\n    image: "axllent/mailpit:v1.24.1" # SMTP',
      "  api:",
      "    image: ${API_IMAGE:-vh-api}",
      "    build: .",
    ].join("\n");
    expect(imagesFromCompose(compose)).toEqual(["postgres:16-alpine", "axllent/mailpit:v1.24.1"]);
    const dockerfile = [
      "FROM node:22-alpine AS base",
      "FROM base AS builder",
      "FROM --platform=linux/amd64 base AS runner",
      "FROM scratch",
    ].join("\n");
    expect(imagesFromDockerfile(dockerfile)).toEqual(["node:22-alpine"]);
  });

  it("names tarballs and tags like docker does", () => {
    expect(withTag("redis")).toBe("redis:latest");
    expect(withTag("registry:5000/x")).toBe("registry:5000/x:latest");
    expect(withTag("dxflrs/garage:v2.3.0")).toBe("dxflrs/garage:v2.3.0");
    expect(tarName("dxflrs/garage:v2.3.0")).toBe("dxflrs_garage_v2.3.0.tar");
    expect(pinnedName("postgres:16-alpine", ["postgres@sha256:abc"])).toBe("postgres:16-alpine@sha256:abc");
    expect(pinnedName("vh-api:latest", [])).toContain("sem digest");
  });

  it("parses lockfile packages with their platform limits", () => {
    const pkgs = lockPackages(LOCK);
    expect(pkgs.map((p) => p.id)).toEqual([
      "@esbuild/win32-x64@0.25.0",
      "@esbuild/linux-x64@0.25.0",
      "zod@3.24.0",
      "local-thing@file:vendor/x",
    ]);
    expect(pkgs[0]).toMatchObject({ integrity: "sha512-AAAA", os: ["win32"], cpu: ["x64"] });
    expect(pkgs[3].kind).toBe("directory");
    expect(installableHere(pkgs[0], "win32", "x64", null)).toBe(true);
    expect(installableHere(pkgs[1], "win32", "x64", null)).toBe(false);
    expect(installableHere({ os: ["!win32"] }, "win32", "x64", null)).toBe(false);
    expect(installableHere({ libc: ["musl"] }, "linux", "x64", "glibc")).toBe(false);
  });

  it("finds the pnpm 9 store index of a package", () => {
    const integrity = `sha512-${Buffer.from([0xab, 0xcd, 0xef]).toString("base64")}`;
    const p = storeIndexPath("/store", integrity)?.replace(/\\/g, "/");
    expect(p).toBe("/store/v3/files/ab/cdef-index.json");
    expect(storeIndexPath("/store", "sha1-xyz")).toBeNull();
  });

  it("reports packages missing from the store, only those installable here", () => {
    const present = new Set([storeIndexPath("/s", "sha512-AAAA")]);
    const res = missingPackages(LOCK, "/s", {
      platform: "win32",
      arch: "x64",
      libc: null,
      exists: (p: string) => present.has(p),
    });
    expect(res).toEqual({ checked: 2, missing: ["zod@3.24.0"] });
  });

  it("reports images without tarball or images.txt line", () => {
    const files = new Set(["postgres_16-alpine.tar", "redis_7-alpine.tar"].map((f) => `/i/${f}`));
    const missing = missingImageFiles(
      ["postgres:16-alpine", "redis:7-alpine", "node:22-alpine"],
      "/i",
      "postgres:16-alpine@sha256:abc\r\n",
      { exists: (p: string) => files.has(p.replace(/\\/g, "/")) },
    );
    expect(missing).toEqual(["redis:7-alpine (não está em images.txt)", "node:22-alpine (sem node_22-alpine.tar)"]);
  });

  it("knows when node_modules came from another store", () => {
    expect(installedStoreDir("hoistPattern: []\nstoreDir: C:\\pnpm\\store\\v3\n")).toBe("C:\\pnpm\\store\\v3");
    expect(installedStoreDir("")).toBeNull();
    expect(sameStore(null, "/repo/plugin/pnpm-store")).toBe(true);
    expect(sameStore("/repo/plugin/pnpm-store/v3", "/repo/plugin/pnpm-store")).toBe(true);
    expect(sameStore("/home/u/.pnpm-store/v3", "/repo/plugin/pnpm-store")).toBe(false);
  });

  it("quotes Windows shell arguments with spaces", () => {
    expect(shellQuote("--store-dir")).toBe("--store-dir");
    expect(shellQuote("C:\\Users\\Pedro Pinho\\plugin")).toBe("\"C:\\Users\\Pedro Pinho\\plugin\"");
    expect(shellQuote("a\"b c")).toBe("\"a\"\"b c\"");
  });

  it("formats sizes in pt-PT", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1,5 KB");
    expect(formatBytes(3 * 1024 ** 3)).toBe("3,0 GB");
  });
});
